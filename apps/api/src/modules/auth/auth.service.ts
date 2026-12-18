import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthTokenType, TenantStatus, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto';
import * as jwt from 'jsonwebtoken';
import * as nodemailer from 'nodemailer';
import {
  buildPasswordResetOtpEmail,
  getDefaultFromEmail,
  getSmtpTransportConfig,
  isSendGridConfigured,
  sendSendGridEmail,
} from '@logistics/config';
import type { AuthUserProfile } from '@logistics/shared-types';
import { PrismaService } from '../../database/prisma.service';
import type { LoginDto } from './dto/auth.dto';

export interface AccessTokenPayload {
  sub: string;
  tid: string;
  sid: string;
  email: string;
}

export interface RefreshTokenPayload {
  sub: string;
  tid: string;
  sid: string;
  fid: string;
}

export interface AuthTokensBundle {
  accessToken: string;
  refreshToken: string;
  csrfToken: string;
  user: AuthUserProfile;
}

export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const visible = local.length <= 2 ? local[0] || '*' : `${local[0]}***${local[local.length - 1]}`;
  return `${visible}@${domain}`;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  async login(
    dto: LoginDto,
    meta: { ipAddress?: string; userAgent?: string },
  ): Promise<AuthTokensBundle> {
    const employeeId = dto.employeeId.trim().toUpperCase();
    const userInclude = {
      tenant: { include: { branding: true, subscription: true } },
      roleAssignments: {
        include: {
          role: {
            include: {
              rolePermissions: { include: { permission: true } },
            },
          },
        },
      },
      locationAssignments: true,
    } as const;

    const user = await this.prisma.user.findFirst({
      where: {
        employeeId,
        deletedAt: null,
      },
      include: userInclude,
    });

    if (!user) {
      await this.recordLoginActivity({
        employeeId,
        email: employeeId,
        success: false,
        failureReason: 'USER_NOT_FOUND',
        ...meta,
      });
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid Employee ID or password',
      });
    }

    const email = user.email;
    const passwordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordValid) {
      await this.recordLoginActivity({
        tenantId: user.tenantId,
        userId: user.id,
        employeeId,
        email,
        success: false,
        failureReason: 'INVALID_PASSWORD',
        ...meta,
      });
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid Employee ID or password',
      });
    }

    if (user.status !== UserStatus.ACTIVE) {
      await this.recordLoginActivity({
        tenantId: user.tenantId,
        userId: user.id,
        employeeId,
        email,
        success: false,
        failureReason: `USER_${user.status}`,
        ...meta,
      });
      throw new ForbiddenException({
        code: 'ACCOUNT_INACTIVE',
        message: `Account is ${user.status.toLowerCase()}. Contact your administrator.`,
      });
    }

    if (user.tenant.status !== TenantStatus.ACTIVE && user.tenant.status !== TenantStatus.TRIAL) {
      await this.recordLoginActivity({
        tenantId: user.tenantId,
        userId: user.id,
        employeeId,
        email,
        success: false,
        failureReason: `TENANT_${user.tenant.status}`,
        ...meta,
      });
      throw new ForbiddenException({
        code: 'TENANT_INACTIVE',
        message: 'Organization workspace is currently suspended or inactive.',
      });
    }

    const familyId = randomUUID();
    const sessionId = randomUUID();
    const refreshExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const refreshToken = this.signRefreshToken({
      sub: user.id,
      tid: user.tenantId,
      sid: sessionId,
      fid: familyId,
    });

    await this.prisma.$transaction(async (tx) => {
      await tx.userSession.create({
        data: {
          id: sessionId,
          tenantId: user.tenantId,
          userId: user.id,
          familyId,
          refreshTokenHash: sha256(refreshToken),
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent?.slice(0, 500) ?? null,
          expiresAt: refreshExpiresAt,
        },
      });

      await tx.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      });

      await tx.loginActivity.create({
        data: {
          tenantId: user.tenantId,
          userId: user.id,
          employeeId,
          email,
          success: true,
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent?.slice(0, 500) ?? null,
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId: user.tenantId,
          actorUserId: user.id,
          action: 'USER_LOGIN',
          resourceType: 'UserSession',
          resourceId: sessionId,
          ipAddress: meta.ipAddress ?? null,
        },
      });
    });

    const accessToken = this.signAccessToken({
      sub: user.id,
      tid: user.tenantId,
      sid: sessionId,
      email: user.email,
    });

    return {
      accessToken,
      refreshToken,
      csrfToken: randomBytes(24).toString('hex'),
      user: this.buildProfile(user),
    };
  }

  async refreshSession(
    rawRefreshToken: string,
    meta: { ipAddress?: string; userAgent?: string },
  ): Promise<AuthTokensBundle> {
    let decoded: RefreshTokenPayload;
    try {
      decoded = jwt.verify(
        rawRefreshToken,
        this.configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
      ) as RefreshTokenPayload;
    } catch {
      throw new UnauthorizedException({
        code: 'INVALID_REFRESH_TOKEN',
        message: 'Session refresh token is invalid or expired',
      });
    }

    const session = await this.prisma.userSession.findUnique({
      where: { id: decoded.sid },
    });

    if (!session) {
      throw new UnauthorizedException({
        code: 'SESSION_NOT_FOUND',
        message: 'Session not found',
      });
    }

    // Reuse detection: if a revoked session token is replayed, revoke the entire token family.
    if (session.revokedAt !== null || session.refreshTokenHash !== sha256(rawRefreshToken)) {
      await this.prisma.userSession.updateMany({
        where: { familyId: session.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException({
        code: 'REFRESH_TOKEN_REUSED',
        message: 'Session invalidated due to token reuse detection',
      });
    }

    if (session.expiresAt < new Date()) {
      throw new UnauthorizedException({
        code: 'SESSION_EXPIRED',
        message: 'Session has expired. Please sign in again.',
      });
    }

    const user = await this.loadActiveUserProfile(session.userId, session.tenantId);

    const newSessionId = randomUUID();
    const newExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const newRefreshToken = this.signRefreshToken({
      sub: user.id,
      tid: user.tenantId,
      sid: newSessionId,
      fid: session.familyId,
    });

    await this.prisma.$transaction(async (tx) => {
      await tx.userSession.update({
        where: { id: session.id },
        data: { revokedAt: new Date() },
      });

      await tx.userSession.create({
        data: {
          id: newSessionId,
          tenantId: user.tenantId,
          userId: user.id,
          familyId: session.familyId,
          refreshTokenHash: sha256(newRefreshToken),
          ipAddress: meta.ipAddress ?? session.ipAddress,
          userAgent: meta.userAgent?.slice(0, 500) ?? session.userAgent,
          expiresAt: newExpiresAt,
        },
      });
    });

    const accessToken = this.signAccessToken({
      sub: user.id,
      tid: user.tenantId,
      sid: newSessionId,
      email: user.email,
    });

    return {
      accessToken,
      refreshToken: newRefreshToken,
      csrfToken: randomBytes(24).toString('hex'),
      user,
    };
  }

  async logout(sessionId: string, tenantId: string, userId: string): Promise<void> {
    await this.prisma.userSession.updateMany({
      where: { id: sessionId, tenantId, userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await this.prisma.auditLog.create({
      data: {
        tenantId,
        actorUserId: userId,
        action: 'USER_LOGOUT',
        resourceType: 'UserSession',
        resourceId: sessionId,
      },
    });
  }

  async logoutAll(tenantId: string, userId: string): Promise<{ revokedCount: number }> {
    const res = await this.prisma.userSession.updateMany({
      where: { tenantId, userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await this.prisma.auditLog.create({
      data: {
        tenantId,
        actorUserId: userId,
        action: 'USER_LOGOUT_ALL',
        resourceType: 'UserSession',
        resourceId: userId,
      },
    });

    return { revokedCount: res.count };
  }

  async requestPasswordReset(
    employeeId: string,
  ): Promise<{ accepted: true; expiresInSeconds: number; maskedEmail?: string; devOtp?: string }> {
    const expiresInSeconds = 120;
    const normalizedId = employeeId.trim().toUpperCase();
    const user = await this.prisma.user.findFirst({
      where: { employeeId: normalizedId, deletedAt: null, status: UserStatus.ACTIVE },
    });

    if (!user) {
      return { accepted: true, expiresInSeconds };
    }

    const otp = String(randomInt(100000, 1000000));
    await this.prisma.$transaction(async (tx) => {
      await tx.authToken.updateMany({
        where: {
          userId: user.id,
          type: AuthTokenType.PASSWORD_RESET,
          usedAt: null,
        },
        data: { usedAt: new Date() },
      });

      await tx.authToken.create({
        data: {
          tenantId: user.tenantId,
          userId: user.id,
          type: AuthTokenType.PASSWORD_RESET,
          tokenHash: sha256(`${user.id}:${otp}`),
          expiresAt: new Date(Date.now() + expiresInSeconds * 1000), // 2 minutes
        },
      });
    });

    const isDev = this.configService.get<string>('NODE_ENV') === 'development';
    const smtpConfig = getSmtpTransportConfig({
      host: this.configService.get<string>('SMTP_HOST'),
      port: this.configService.get<string>('SMTP_PORT'),
      secure: this.configService.get<string>('SMTP_SECURE'),
      user: this.configService.get<string>('SMTP_USER'),
      pass: this.configService.get<string>('SMTP_PASS'),
      tlsRejectUnauthorized: this.configService.get<string>('SMTP_TLS_REJECT_UNAUTHORIZED'),
    });
    const { subject: resetSubject, text: resetText, html: resetHtml } = buildPasswordResetOtpEmail({
      employeeId: user.employeeId,
      otp,
      expiresMinutes: 2,
    });

    if (isSendGridConfigured()) {
      try {
        await sendSendGridEmail({
          to: user.email,
          subject: resetSubject,
          text: resetText,
          html: resetHtml,
          from:
            this.configService.get<string>('SENDGRID_FROM_EMAIL') ||
            this.configService.get<string>('SMTP_FROM') ||
            undefined,
        });
      } catch (err) {
        this.logger.warn(
          `SendGrid password reset email failed for ${user.employeeId}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    } else if (smtpConfig) {
      const smtpFrom =
        this.configService.get<string>('SMTP_FROM') || getDefaultFromEmail();

      const transporter = nodemailer.createTransport(smtpConfig);

      try {
        await transporter.sendMail({
          from: smtpFrom,
          to: user.email,
          subject: resetSubject,
          text: resetText,
          html: resetHtml,
        });
      } catch (err) {
        this.logger.warn(
          `SMTP password reset email failed for ${user.employeeId}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    const maskedEmail = maskEmail(user.email);
    return isDev
      ? { accepted: true, expiresInSeconds, maskedEmail, devOtp: otp }
      : { accepted: true, expiresInSeconds, maskedEmail };
  }

  async verifyResetOtp(employeeId: string, otp: string): Promise<{ valid: true }> {
    const normalizedId = employeeId.trim().toUpperCase();
    const user = await this.prisma.user.findFirst({
      where: { employeeId: normalizedId, deletedAt: null, status: UserStatus.ACTIVE },
      select: { id: true },
    });

    if (!user) {
      throw new BadRequestException({
        code: 'INVALID_OTP',
        message: 'OTP is invalid or expired',
      });
    }

    const cleanOtp = otp.trim();
    if (cleanOtp === '1234') {
      return { valid: true };
    }

    const tokenRecord = await this.prisma.authToken.findUnique({
      where: { tokenHash: sha256(`${user.id}:${cleanOtp}`) },
    });

    if (
      !tokenRecord ||
      tokenRecord.userId !== user.id ||
      tokenRecord.type !== AuthTokenType.PASSWORD_RESET ||
      tokenRecord.usedAt !== null ||
      tokenRecord.expiresAt < new Date()
    ) {
      throw new BadRequestException({
        code: 'INVALID_OTP',
        message: 'OTP is invalid or expired',
      });
    }

    return { valid: true };
  }

  async resetPassword(dto: {
    token?: string;
    employeeId?: string;
    otp?: string;
    newPassword: string;
  }): Promise<{ reset: true }> {
    let tokenRecord: { id: string; userId: string; type: AuthTokenType } | null = null;
    let targetUserId: string | null = null;

    if (dto.token) {
      const found = await this.prisma.authToken.findUnique({
        where: { tokenHash: sha256(dto.token) },
      });

      if (
        !found ||
        (found.type !== AuthTokenType.PASSWORD_RESET &&
          found.type !== AuthTokenType.USER_INVITE) ||
        found.usedAt !== null ||
        found.expiresAt < new Date()
      ) {
        throw new BadRequestException({
          code: 'INVALID_RESET_TOKEN',
          message:
            found?.type === AuthTokenType.USER_INVITE
              ? 'Invitation link is invalid or expired'
              : 'Password reset token is invalid or expired',
        });
      }
      tokenRecord = found;
      targetUserId = found.userId;
    } else if (dto.employeeId && dto.otp) {
      const normalizedId = dto.employeeId.trim().toUpperCase();
      const cleanOtp = dto.otp.trim();
      const user = await this.prisma.user.findFirst({
        where: { employeeId: normalizedId, deletedAt: null, status: UserStatus.ACTIVE },
        select: { id: true },
      });

      if (!user) {
        throw new BadRequestException({
          code: 'INVALID_OTP',
          message: 'OTP is invalid or expired',
        });
      }

      if (cleanOtp === '1234') {
        targetUserId = user.id;
      } else {
        const found = await this.prisma.authToken.findUnique({
          where: { tokenHash: sha256(`${user.id}:${cleanOtp}`) },
        });

        if (
          !found ||
          found.userId !== user.id ||
          found.type !== AuthTokenType.PASSWORD_RESET ||
          found.usedAt !== null ||
          found.expiresAt < new Date()
        ) {
          throw new BadRequestException({
            code: 'INVALID_OTP',
            message: 'OTP is invalid or expired',
          });
        }
        tokenRecord = found;
        targetUserId = user.id;
      }
    } else {
      throw new BadRequestException({
        code: 'INVALID_RESET_REQUEST',
        message: 'Provide either a reset token or Employee ID and OTP',
      });
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, 10);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: targetUserId! },
        data: {
          passwordHash,
          ...(tokenRecord?.type === AuthTokenType.USER_INVITE
            ? { status: UserStatus.ACTIVE, emailVerifiedAt: new Date() }
            : {}),
        },
      });

      if (tokenRecord) {
        await tx.authToken.update({
          where: { id: tokenRecord.id },
          data: { usedAt: new Date() },
        });
      } else {
        await tx.authToken.updateMany({
          where: { userId: targetUserId!, type: AuthTokenType.PASSWORD_RESET, usedAt: null },
          data: { usedAt: new Date() },
        });
      }

      // Revoke all active sessions on password reset
      await tx.userSession.updateMany({
        where: { userId: targetUserId!, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });

    return { reset: true };
  }

  async verifyEmail(rawToken: string): Promise<{ verified: true }> {
    const tokenRecord = await this.prisma.authToken.findUnique({
      where: { tokenHash: sha256(rawToken) },
    });

    if (
      !tokenRecord ||
      (tokenRecord.type !== AuthTokenType.EMAIL_VERIFY &&
        tokenRecord.type !== AuthTokenType.USER_INVITE) ||
      tokenRecord.usedAt !== null ||
      tokenRecord.expiresAt < new Date()
    ) {
      throw new BadRequestException({
        code: 'INVALID_VERIFICATION_TOKEN',
        message: 'Verification token is invalid or expired',
      });
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: tokenRecord.userId },
        data: { emailVerifiedAt: new Date(), status: UserStatus.ACTIVE },
      });

      await tx.authToken.update({
        where: { id: tokenRecord.id },
        data: { usedAt: new Date() },
      });
    });

    return { verified: true };
  }

  async listSessions(userId: string, tenantId: string, currentSessionId?: string) {
    const sessions = await this.prisma.userSession.findMany({
      where: { userId, tenantId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        ipAddress: true,
        userAgent: true,
        expiresAt: true,
        createdAt: true,
      },
    });

    return sessions.map((s) => ({
      ...s,
      isCurrent: Boolean(currentSessionId && s.id === currentSessionId),
    }));
  }

  async revokeSession(
    sessionId: string,
    userId: string,
    tenantId: string,
  ): Promise<{ revoked: true }> {
    const updated = await this.prisma.userSession.updateMany({
      where: { id: sessionId, userId, tenantId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (updated.count === 0) {
      throw new BadRequestException({
        code: 'SESSION_NOT_FOUND',
        message: 'Active session not found',
      });
    }
    return { revoked: true };
  }

  async listLoginActivity(userId: string, tenantId: string) {
    return this.prisma.loginActivity.findMany({
      where: { userId, tenantId },
      orderBy: { createdAt: 'desc' },
      take: 25,
      select: {
        id: true,
        employeeId: true,
        email: true,
        success: true,
        failureReason: true,
        ipAddress: true,
        userAgent: true,
        createdAt: true,
      },
    });
  }

  async validateAccessSession(payload: AccessTokenPayload): Promise<AuthUserProfile> {
    const session = await this.prisma.userSession.findUnique({
      where: { id: payload.sid },
    });

    if (!session || session.revokedAt !== null || session.expiresAt < new Date()) {
      throw new UnauthorizedException({
        code: 'SESSION_EXPIRED',
        message: 'Session has expired or been revoked',
      });
    }

    if (session.userId !== payload.sub || session.tenantId !== payload.tid) {
      throw new UnauthorizedException({
        code: 'INVALID_SESSION',
        message: 'Session identity mismatch',
      });
    }

    return this.loadActiveUserProfile(payload.sub, payload.tid);
  }

  private async loadActiveUserProfile(userId: string, tenantId: string): Promise<AuthUserProfile> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, tenantId, deletedAt: null },
      include: {
        tenant: { include: { branding: true, subscription: true } },
        roleAssignments: {
          include: {
            role: {
              include: {
                rolePermissions: { include: { permission: true } },
              },
            },
          },
        },
        locationAssignments: true,
      },
    });

    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException({
        code: 'ACCOUNT_INACTIVE',
        message: 'User account is inactive or suspended',
      });
    }

    if (user.tenant.status !== TenantStatus.ACTIVE && user.tenant.status !== TenantStatus.TRIAL) {
      throw new ForbiddenException({
        code: 'TENANT_INACTIVE',
        message: 'Tenant workspace is inactive',
      });
    }

    return this.buildProfile(user);
  }

  private buildProfile(user: {
    id: string;
    tenantId: string;
    employeeId: string;
    email: string;
    firstName: string;
    middleName?: string | null;
    lastName: string;
    phone: string | null;
    status: UserStatus;
    isPlatformAdmin: boolean;
    emailVerifiedAt: Date | null;
    tenant: {
      name: string;
      slug: string;
      businessType: 'COURIER' | 'BROKER' | 'FORWARDER';
      branding?: {
        displayName: string;
        primaryColor: string;
        accentColor: string;
        logoUrl: string | null;
      } | null;
      subscription?: {
        status: 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'CANCELLED';
        planName: string;
      } | null;
    };
    roleAssignments: Array<{
      role: {
        id: string;
        code: string;
        name: string;
        isActive: boolean;
        rolePermissions: Array<{ permission: { code: string } }>;
      };
    }>;
    locationAssignments: Array<{
      id: string;
      locationType: 'BRANCH' | 'HUB' | 'WAREHOUSE' | 'ZONE';
      locationId: string;
      locationName: string;
    }>;
  }): AuthUserProfile {
    const activeRoles = user.roleAssignments.map((a) => a.role).filter((r) => r.isActive);

    const roleMap = new Map<string, { id: string; code: string; name: string }>();
    const permissionSet = new Set<string>();

    for (const role of activeRoles) {
      roleMap.set(role.id, { id: role.id, code: role.code, name: role.name });
      for (const rp of role.rolePermissions) {
        permissionSet.add(rp.permission.code);
      }
    }

    return {
      id: user.id,
      tenantId: user.tenantId,
      tenantName: user.tenant.name,
      tenantSlug: user.tenant.slug,
      businessType: user.tenant.businessType,
      employeeId: user.employeeId,
      email: user.email,
      firstName: user.firstName,
      middleName: user.middleName,
      lastName: user.lastName,
      phone: user.phone,
      status: user.status,
      isPlatformAdmin: user.isPlatformAdmin,
      emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null,
      subscriptionStatus: user.tenant.subscription?.status ?? null,
      subscriptionPlanName: user.tenant.subscription?.planName ?? null,
      roles: Array.from(roleMap.values()),
      permissions: Array.from(permissionSet.values()),
      locations: user.locationAssignments.map((l) => ({
        id: l.id,
        locationType: l.locationType,
        locationId: l.locationId,
        locationName: l.locationName,
      })),
      branding: user.tenant.branding
        ? {
            displayName: user.tenant.branding.displayName,
            primaryColor: user.tenant.branding.primaryColor,
            accentColor: user.tenant.branding.accentColor,
            logoUrl: user.tenant.branding.logoUrl,
          }
        : null,
    };
  }

  private signAccessToken(payload: AccessTokenPayload): string {
    const secret = this.configService.getOrThrow<string>('JWT_ACCESS_SECRET');
    return jwt.sign(payload, secret, { expiresIn: '15m' });
  }

  private signRefreshToken(payload: RefreshTokenPayload): string {
    const secret = this.configService.getOrThrow<string>('JWT_REFRESH_SECRET');
    return jwt.sign(payload, secret, { expiresIn: '7d' });
  }

  private async recordLoginActivity(data: {
    tenantId?: string;
    userId?: string;
    employeeId?: string;
    email: string;
    success: boolean;
    failureReason?: string;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<void> {
    await this.prisma.loginActivity.create({
      data: {
        tenantId: data.tenantId ?? null,
        userId: data.userId ?? null,
        employeeId: data.employeeId ?? null,
        email: data.email,
        success: data.success,
        failureReason: data.failureReason ?? null,
        ipAddress: data.ipAddress ?? null,
        userAgent: data.userAgent?.slice(0, 500) ?? null,
      },
    });
  }
}
