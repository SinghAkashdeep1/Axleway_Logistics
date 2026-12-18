import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthTokenType, InAppNotificationSeverity, Prisma, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import * as nodemailer from 'nodemailer';
import {
  buildUserInviteEmail,
  getDefaultFromEmail,
  getSmtpTransportConfig,
  isSendGridConfigured,
  sendSendGridEmail,
} from '@logistics/config';
import type { AuthUserProfile, TenantUserSummary } from '@logistics/shared-types';
import { PrismaService } from '../../database/prisma.service';
import { SequenceService } from '../../database/sequence.service';
import { sha256 } from '../auth/auth.service';
import { NotificationsService } from '../notifications/notifications.service';
import type {
  CreateUserDto,
  InviteUserDto,
  LocationAssignmentItemDto,
  UpdateUserDto,
} from './dto/user.dto';

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly configService: ConfigService = undefined as unknown as ConfigService,
    @Optional() private readonly notificationsService?: NotificationsService,
    @Optional() private readonly sequenceService?: SequenceService,
  ) {}

  async listUsers(
    tenantId: string,
    page = 1,
    limit = 20,
    search?: string,
    actor?: AuthUserProfile,
  ): Promise<{ items: TenantUserSummary[]; total: number; page: number; limit: number }> {
    const safeLimit = Math.min(Math.max(limit, 1), 100);
    const safePage = Math.max(page, 1);

    let scopedIds: string[] | undefined;
    if (actor && !this.isRootTenantAdmin(actor)) {
      const descendants = await this.getDescendantUserIds(tenantId, actor.id);
      scopedIds = [actor.id, ...descendants];
    }

    const where: Prisma.UserWhereInput = {
      tenantId,
      deletedAt: null,
      ...(scopedIds ? { id: { in: scopedIds } } : {}),
      ...(search
        ? {
            OR: [
              { employeeId: { contains: search, mode: 'insensitive' as const } },
              { email: { contains: search, mode: 'insensitive' as const } },
              { firstName: { contains: search, mode: 'insensitive' as const } },
              { lastName: { contains: search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip: (safePage - 1) * safeLimit,
        take: safeLimit,
        orderBy: { createdAt: 'desc' },
        include: {
          parentUser: {
            select: { id: true, employeeId: true, firstName: true, lastName: true },
          },
          roleAssignments: { include: { role: true } },
          locationAssignments: true,
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items: rows.map((u) => this.mapUser(u)),
      total,
      page: safePage,
      limit: safeLimit,
    };
  }

  async getUserById(
    tenantId: string,
    userId: string,
    actor?: AuthUserProfile,
  ): Promise<TenantUserSummary> {
    await this.assertCanAccessUser(tenantId, userId, actor, { allowSelf: true });
    const user = await this.prisma.user.findFirst({
      where: { id: userId, tenantId, deletedAt: null },
      include: {
        parentUser: {
          select: { id: true, employeeId: true, firstName: true, lastName: true },
        },
        roleAssignments: { include: { role: true } },
        locationAssignments: true,
      },
    });
    if (!user) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found' });
    }
    return this.mapUser(user);
  }

  async createUser(
    tenantId: string,
    actorUserId: string,
    dto: CreateUserDto,
  ): Promise<TenantUserSummary> {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findFirst({
      where: { tenantId, email },
    });
    if (existing) {
      throw new ConflictException({
        code: 'USER_EMAIL_EXISTS',
        message: `User "${email}" already exists in this organization`,
      });
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const validRoles = dto.roleIds?.length
      ? await this.prisma.role.findMany({
          where: { id: { in: dto.roleIds }, tenantId, isActive: true },
        })
      : [];

    const created = await this.prisma.$transaction(async (tx) => {
      const employeeId = await this.resolveEmployeeId(tx, tenantId, dto.employeeId);
      const user = await tx.user.create({
        data: {
          tenantId,
          parentUserId: actorUserId,
          employeeId,
          email,
          passwordHash,
          firstName: dto.firstName.trim(),
          middleName: dto.middleName?.trim() || null,
          lastName: dto.lastName?.trim() || '',
          phone: dto.phone?.trim() ?? null,
          status: UserStatus.ACTIVE,
          emailVerifiedAt: new Date(),
        },
      });

      if (validRoles.length > 0) {
        await tx.userRoleAssignment.createMany({
          data: validRoles.map((r) => ({
            tenantId,
            userId: user.id,
            roleId: r.id,
          })),
        });
      }

      await tx.auditLog.create({
        data: {
          tenantId,
          actorUserId,
          action: 'USER_CREATED',
          resourceType: 'User',
          resourceId: user.id,
          metadata: { email, employeeId },
        },
      });

      return user;
    });

    await this.notificationsService?.recordActivity({
      tenantId,
      actorUserId,
      event: 'USER_CREATED',
      title: 'Team Member Added',
      message: `${created.firstName} ${created.lastName} (${created.email}) was added to the workspace.`,
      severity: InAppNotificationSeverity.SUCCESS,
      resourceType: 'User',
      resourceId: created.id,
      actionUrl: '/app/users',
    });

    return this.getUserById(tenantId, created.id);
  }

  async inviteUser(
    tenantId: string,
    actorUserId: string,
    dto: InviteUserDto,
  ): Promise<{ user: TenantUserSummary; inviteUrl?: string; emailSent: boolean }> {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findFirst({
      where: { tenantId, email },
    });
    if (existing) {
      throw new ConflictException({
        code: 'USER_EMAIL_EXISTS',
        message: `User "${email}" already exists in this organization`,
      });
    }

    const rawInviteToken = randomBytes(32).toString('hex');
    const hasInitialPassword = Boolean(dto.password && dto.password.length >= 8);
    const passwordHash = hasInitialPassword
      ? await bcrypt.hash(dto.password!, 10)
      : await bcrypt.hash(randomBytes(16).toString('hex'), 10);
    const validRoles = dto.roleIds?.length
      ? await this.prisma.role.findMany({
          where: { id: { in: dto.roleIds }, tenantId, isActive: true },
        })
      : [];

    const created = await this.prisma.$transaction(async (tx) => {
      const employeeId = await this.resolveEmployeeId(tx, tenantId, dto.employeeId);
      const user = await tx.user.create({
        data: {
          tenantId,
          parentUserId: actorUserId,
          employeeId,
          email,
          passwordHash,
          firstName: dto.firstName.trim(),
          middleName: dto.middleName?.trim() || null,
          lastName: dto.lastName?.trim() || '',
          status: hasInitialPassword ? UserStatus.ACTIVE : UserStatus.INVITED,
          ...(hasInitialPassword ? { emailVerifiedAt: new Date() } : {}),
        },
      });

      if (validRoles.length > 0) {
        await tx.userRoleAssignment.createMany({
          data: validRoles.map((r) => ({
            tenantId,
            userId: user.id,
            roleId: r.id,
          })),
        });
      }

      await tx.authToken.create({
        data: {
          tenantId,
          userId: user.id,
          type: AuthTokenType.USER_INVITE,
          tokenHash: sha256(rawInviteToken),
          expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000),
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          actorUserId,
          action: 'USER_INVITED',
          resourceType: 'User',
          resourceId: user.id,
          metadata: { email, employeeId },
        },
      });

      return user;
    });

    const frontendUrl = (this.configService?.get<string>('FRONTEND_URL') || 'http://localhost:5173').replace(/\/$/, '');
    const inviteUrl = `${frontendUrl}/reset-password?token=${encodeURIComponent(rawInviteToken)}&invite=1`;
    const emailSent = await this.sendInviteEmail(tenantId, email, created.employeeId, inviteUrl);
    await this.notificationsService?.recordActivity({
      tenantId,
      actorUserId,
      event: 'USER_INVITED',
      title: 'Team Member Invited',
      message: `Invitation created for ${email}.`,
      severity: InAppNotificationSeverity.INFO,
      resourceType: 'User',
      resourceId: created.id,
      actionUrl: '/app/users',
    });

    return { user: await this.getUserById(tenantId, created.id), inviteUrl, emailSent };
  }

  async regenerateInviteLink(
    tenantId: string,
    actorUserId: string,
    userId: string,
    actor?: AuthUserProfile,
  ): Promise<{ inviteUrl: string; emailSent: boolean }> {
    await this.assertCanAccessUser(tenantId, userId, actor, { allowSelf: false });
    const existing = await this.prisma.user.findFirst({
      where: { id: userId, tenantId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found' });
    }
    if (existing.status !== UserStatus.INVITED) {
      throw new BadRequestException({
        code: 'USER_ALREADY_ACTIVE',
        message: 'User has already activated their account. Use password reset or edit user password instead.',
      });
    }

    const rawInviteToken = randomBytes(32).toString('hex');
    await this.prisma.$transaction(async (tx) => {
      await tx.authToken.updateMany({
        where: {
          userId: existing.id,
          type: AuthTokenType.USER_INVITE,
          usedAt: null,
        },
        data: { usedAt: new Date() },
      });

      await tx.authToken.create({
        data: {
          tenantId,
          userId: existing.id,
          type: AuthTokenType.USER_INVITE,
          tokenHash: sha256(rawInviteToken),
          expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000),
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          actorUserId,
          action: 'USER_INVITE_REGENERATED',
          resourceType: 'User',
          resourceId: existing.id,
          metadata: { email: existing.email, employeeId: existing.employeeId },
        },
      });
    });

    const frontendUrl = (this.configService?.get<string>('FRONTEND_URL') || 'http://localhost:5173').replace(/\/$/, '');
    const inviteUrl = `${frontendUrl}/reset-password?token=${encodeURIComponent(rawInviteToken)}&invite=1`;
    const emailSent = await this.sendInviteEmail(tenantId, existing.email, existing.employeeId, inviteUrl);
    return { inviteUrl, emailSent };
  }

  private async sendInviteEmail(
    tenantId: string,
    email: string,
    employeeId: string,
    inviteUrl: string,
  ): Promise<boolean> {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { name: true, branding: { select: { displayName: true } } },
    });
    const companyName = tenant?.branding?.displayName || tenant?.name || 'Axleway';
    const { subject: inviteSubject, text: inviteText, html: inviteHtml } = buildUserInviteEmail({
      brandName: companyName,
      employeeId,
      inviteUrl,
      expiresHours: 72,
    });
    const smtpConfig = getSmtpTransportConfig({
      host: this.configService?.get<string>('SMTP_HOST'),
      port: this.configService?.get<string>('SMTP_PORT'),
      secure: this.configService?.get<string>('SMTP_SECURE'),
      user: this.configService?.get<string>('SMTP_USER'),
      pass: this.configService?.get<string>('SMTP_PASS'),
      tlsRejectUnauthorized: this.configService?.get<string>('SMTP_TLS_REJECT_UNAUTHORIZED'),
    });

    let emailSent = false;
    if (isSendGridConfigured()) {
      try {
        await sendSendGridEmail({
          to: email,
          subject: inviteSubject,
          text: inviteText,
          html: inviteHtml,
          from:
            this.configService?.get<string>('SENDGRID_FROM_EMAIL') ||
            this.configService?.get<string>('SMTP_FROM') ||
            undefined,
        });
        emailSent = true;
      } catch (err) {
        this.logger.warn(
          `SendGrid invite email failed for ${email}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    } else if (smtpConfig) {
      const transporter = nodemailer.createTransport(smtpConfig);
      try {
        await transporter.sendMail({
          from: this.configService?.get<string>('SMTP_FROM') || getDefaultFromEmail(),
          to: email,
          subject: inviteSubject,
          text: inviteText,
          html: inviteHtml,
        });
        emailSent = true;
      } catch (err) {
        this.logger.warn(
          `SMTP invite email failed for ${email}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
    return emailSent;
  }

  async updateUser(
    tenantId: string,
    actorUserId: string,
    userId: string,
    dto: UpdateUserDto,
    actor?: AuthUserProfile,
  ): Promise<TenantUserSummary> {
    await this.assertCanAccessUser(tenantId, userId, actor, { allowSelf: true });
    const existing = await this.prisma.user.findFirst({
      where: { id: userId, tenantId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found' });
    }

    const passwordHash = dto.password ? await bcrypt.hash(dto.password, 10) : undefined;

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: existing.id },
        data: {
          firstName: dto.firstName?.trim() ?? existing.firstName,
          middleName: dto.middleName !== undefined ? dto.middleName.trim() || null : existing.middleName,
          lastName: dto.lastName?.trim() ?? existing.lastName,
          phone: dto.phone !== undefined ? dto.phone.trim() || null : existing.phone,
          ...(passwordHash
            ? {
                passwordHash,
                ...(existing.status === UserStatus.INVITED
                  ? {
                      status: UserStatus.ACTIVE,
                      emailVerifiedAt: existing.emailVerifiedAt ?? new Date(),
                    }
                  : {}),
              }
            : {}),
        },
      });

      if (passwordHash) {
        await tx.userSession.updateMany({
          where: { userId: existing.id, tenantId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      await tx.auditLog.create({
        data: {
          tenantId,
          actorUserId,
          action: 'USER_UPDATED',
          resourceType: 'User',
          resourceId: existing.id,
          ...(passwordHash ? { metadata: { passwordUpdatedByAdmin: true } } : {}),
        },
      });
    });

    await this.notificationsService?.recordActivity({
      tenantId,
      actorUserId,
      event: 'USER_UPDATED',
      title: 'Team Member Updated',
      message: `${existing.email} profile details updated.`,
      severity: InAppNotificationSeverity.INFO,
      resourceType: 'User',
      resourceId: existing.id,
      actionUrl: '/app/users',
    });

    return this.getUserById(tenantId, existing.id);
  }

  async updateUserStatus(
    tenantId: string,
    actorUserId: string,
    userId: string,
    status: Extract<UserStatus, 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED'>,
    reason?: string,
    actor?: AuthUserProfile,
  ): Promise<TenantUserSummary> {
    if (actorUserId === userId && status !== UserStatus.ACTIVE) {
      throw new ForbiddenException({
        code: 'CANNOT_SUSPEND_SELF',
        message: 'You cannot suspend or deactivate your own account',
      });
    }
    await this.assertCanAccessUser(tenantId, userId, actor, { allowSelf: false });

    const existing = await this.prisma.user.findFirst({
      where: { id: userId, tenantId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found' });
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: existing.id },
        data: {
          status,
          suspendedReason: status === UserStatus.ACTIVE ? null : (reason ?? null),
        },
      });

      if (status !== UserStatus.ACTIVE) {
        await tx.userSession.updateMany({
          where: { userId: existing.id, tenantId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      await tx.auditLog.create({
        data: {
          tenantId,
          actorUserId,
          action: `USER_STATUS_${status}`,
          resourceType: 'User',
          resourceId: existing.id,
          metadata: reason ? { reason } : undefined,
        },
      });
    });

    await this.notificationsService?.recordActivity({
      tenantId,
      actorUserId,
      event: 'USER_STATUS_UPDATED',
      title: `User Status → ${status}`,
      message: `${existing.email} status changed to ${status}.`,
      severity:
        status === UserStatus.SUSPENDED || status === UserStatus.DEACTIVATED
          ? InAppNotificationSeverity.WARNING
          : InAppNotificationSeverity.INFO,
      resourceType: 'User',
      resourceId: existing.id,
      actionUrl: '/app/users',
    });

    return this.getUserById(tenantId, existing.id);
  }

  async assignRoles(
    tenantId: string,
    actorUserId: string,
    userId: string,
    roleIds: string[],
    actor?: AuthUserProfile,
  ): Promise<TenantUserSummary> {
    await this.assertCanAccessUser(tenantId, userId, actor, { allowSelf: false });
    const existing = await this.prisma.user.findFirst({
      where: { id: userId, tenantId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found' });
    }

    const roles = await this.prisma.role.findMany({
      where: { id: { in: roleIds }, tenantId, isActive: true },
    });
    if (roles.length !== new Set(roleIds).size) {
      throw new BadRequestException({
        code: 'INVALID_ROLES',
        message: 'One or more roles are invalid or inactive for this tenant',
      });
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.userRoleAssignment.deleteMany({ where: { tenantId, userId: existing.id } });
      if (roles.length > 0) {
        await tx.userRoleAssignment.createMany({
          data: roles.map((r) => ({ tenantId, userId: existing.id, roleId: r.id })),
        });
      }
      await tx.auditLog.create({
        data: {
          tenantId,
          actorUserId,
          action: 'USER_ROLES_ASSIGNED',
          resourceType: 'User',
          resourceId: existing.id,
          metadata: { roleIds },
        },
      });
    });

    await this.notificationsService?.recordActivity({
      tenantId,
      actorUserId,
      event: 'USER_ROLES_UPDATED',
      title: 'User Roles Updated',
      message: `Updated role assignments for ${existing.email}.`,
      severity: InAppNotificationSeverity.INFO,
      resourceType: 'User',
      resourceId: existing.id,
      actionUrl: '/app/users',
    });

    return this.getUserById(tenantId, existing.id);
  }

  async assignLocations(
    tenantId: string,
    actorUserId: string,
    userId: string,
    locations: LocationAssignmentItemDto[],
    actor?: AuthUserProfile,
  ): Promise<TenantUserSummary> {
    await this.assertCanAccessUser(tenantId, userId, actor, { allowSelf: false });
    const existing = await this.prisma.user.findFirst({
      where: { id: userId, tenantId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found' });
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.userLocationAssignment.deleteMany({ where: { tenantId, userId: existing.id } });
      if (locations.length > 0) {
        await tx.userLocationAssignment.createMany({
          data: locations.map((loc) => ({
            tenantId,
            userId: existing.id,
            locationType: loc.locationType,
            locationId: loc.locationId.trim(),
            locationName: loc.locationName.trim(),
          })),
        });
      }
      await tx.auditLog.create({
        data: {
          tenantId,
          actorUserId,
          action: 'USER_LOCATIONS_ASSIGNED',
          resourceType: 'User',
          resourceId: existing.id,
          metadata: { count: locations.length },
        },
      });
    });

    await this.notificationsService?.recordActivity({
      tenantId,
      actorUserId,
      event: 'USER_LOCATIONS_UPDATED',
      title: 'User Locations Updated',
      message: `Updated location access for ${existing.email}.`,
      severity: InAppNotificationSeverity.INFO,
      resourceType: 'User',
      resourceId: existing.id,
      actionUrl: '/app/users',
    });

    return this.getUserById(tenantId, existing.id);
  }

  async getUserActivity(tenantId: string, userId: string, actor?: AuthUserProfile) {
    await this.assertCanAccessUser(tenantId, userId, actor, { allowSelf: true });
    const existing = await this.prisma.user.findFirst({
      where: { id: userId, tenantId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found' });
    }

    const [logins, audits] = await Promise.all([
      this.prisma.loginActivity.findMany({
        where: { tenantId, userId: existing.id },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
      this.prisma.auditLog.findMany({
        where: { tenantId, actorUserId: existing.id },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
    ]);

    return { logins, audits };
  }

  private async resolveEmployeeId(
    tx: Prisma.TransactionClient,
    tenantId: string,
    requestedEmployeeId?: string,
  ): Promise<string> {
    if (requestedEmployeeId?.trim()) {
      const normalized = requestedEmployeeId.trim().toUpperCase();
      const existing = await tx.user.findUnique({
        where: { employeeId: normalized },
        select: { id: true },
      });
      if (existing) {
        throw new ConflictException({
          code: 'EMPLOYEE_ID_EXISTS',
          message: `Employee ID "${normalized}" is already in use`,
        });
      }
      return normalized;
    }

    const tenant = await tx.tenant.findUnique({
      where: { id: tenantId },
      select: { slug: true },
    });

    if (this.sequenceService) {
      for (let attempt = 0; attempt < 25; attempt += 1) {
        const seq = await this.sequenceService.nextSequence(tx, tenantId, 'EMPLOYEE');
        const candidate = this.sequenceService.formatEmployeeId(tenant?.slug, seq);
        const existing = await tx.user.findUnique({
          where: { employeeId: candidate },
          select: { id: true },
        });
        if (!existing) {
          return candidate;
        }
      }
    }

    const prefix =
      (tenant?.slug || '')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 3) || 'EMP';
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const candidate = `${prefix}-${randomBytes(3).toString('hex').toUpperCase()}`;
      const existing = await tx.user.findUnique({
        where: { employeeId: candidate },
        select: { id: true },
      });
      if (!existing) {
        return candidate;
      }
    }

    throw new ConflictException({
      code: 'EMPLOYEE_ID_GENERATION_FAILED',
      message: 'Could not generate a unique Employee ID. Please provide one manually.',
    });
  }

  private isRootTenantAdmin(actor?: AuthUserProfile): boolean {
    return (
      !actor ||
      actor.isPlatformAdmin ||
      actor.roles.some((r) => r.code === 'COMPANY_ADMIN')
    );
  }

  private async getDescendantUserIds(tenantId: string, rootUserId: string): Promise<Set<string>> {
    const rows = await this.prisma.user.findMany({
      where: { tenantId, deletedAt: null },
      select: { id: true, parentUserId: true },
    });
    const childrenByParent = new Map<string, string[]>();
    for (const row of rows) {
      if (!row.parentUserId) continue;
      const list = childrenByParent.get(row.parentUserId);
      if (list) {
        list.push(row.id);
      } else {
        childrenByParent.set(row.parentUserId, [row.id]);
      }
    }

    const descendants = new Set<string>();
    const queue: string[] = [rootUserId];
    while (queue.length > 0) {
      const current = queue.shift()!;
      const children = childrenByParent.get(current) ?? [];
      for (const childId of children) {
        if (!descendants.has(childId) && childId !== rootUserId) {
          descendants.add(childId);
          queue.push(childId);
        }
      }
    }
    return descendants;
  }

  private async assertCanAccessUser(
    tenantId: string,
    targetUserId: string,
    actor?: AuthUserProfile,
    options?: { allowSelf?: boolean },
  ): Promise<void> {
    if (this.isRootTenantAdmin(actor)) return;
    if (options?.allowSelf && actor!.id === targetUserId) return;

    const descendants = await this.getDescendantUserIds(tenantId, actor!.id);
    if (!descendants.has(targetUserId)) {
      throw new ForbiddenException({
        code: 'USER_HIERARCHY_FORBIDDEN',
        message: 'You can only view or manage users in your child hierarchy',
      });
    }
  }

  private mapUser(u: {
    id: string;
    tenantId: string;
    employeeId: string;
    email: string;
    firstName: string;
    middleName?: string | null;
    lastName: string;
    phone: string | null;
    status: UserStatus;
    emailVerifiedAt: Date | null;
    lastLoginAt: Date | null;
    createdAt: Date;
    parentUserId?: string | null;
    parentUser?: {
      id: string;
      employeeId: string;
      firstName: string;
      lastName: string;
    } | null;
    roleAssignments: Array<{ role: { id: string; code: string; name: string } }>;
    locationAssignments: Array<{
      id: string;
      locationType: 'BRANCH' | 'HUB' | 'WAREHOUSE' | 'ZONE';
      locationId: string;
      locationName: string;
    }>;
  }): TenantUserSummary {
    return {
      id: u.id,
      tenantId: u.tenantId,
      employeeId: u.employeeId,
      email: u.email,
      firstName: u.firstName,
      middleName: u.middleName,
      lastName: u.lastName,
      phone: u.phone,
      status: u.status,
      emailVerifiedAt: u.emailVerifiedAt?.toISOString() ?? null,
      lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
      createdAt: u.createdAt.toISOString(),
      parentUserId: u.parentUserId ?? null,
      parentUser: u.parentUser
        ? {
            id: u.parentUser.id,
            employeeId: u.parentUser.employeeId,
            firstName: u.parentUser.firstName,
            lastName: u.parentUser.lastName,
          }
        : null,
      roles: u.roleAssignments.map((a) => ({
        id: a.role.id,
        code: a.role.code,
        name: a.role.name,
      })),
      locations: u.locationAssignments.map((l) => ({
        id: l.id,
        locationType: l.locationType,
        locationId: l.locationId,
        locationName: l.locationName,
      })),
    };
  }
}
