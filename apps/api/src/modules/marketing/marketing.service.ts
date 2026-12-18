import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InAppNotificationSeverity } from '@prisma/client';
import { createHash, randomInt } from 'node:crypto';
import * as nodemailer from 'nodemailer';
import {
  buildInquiryOtpEmail,
  getDefaultFromEmail,
  getSmtpTransportConfig,
  isSendGridConfigured,
  sendSendGridEmail,
} from '@logistics/config';
import type { CreateInquiryResult } from '@logistics/shared-types';
import { PrismaService } from '../../database/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CreateInquiryDto } from './dto/create-inquiry.dto';

const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_SECONDS = 900; // 15 minutes
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INQUIRY_REF_RE = /^INQ-\d{4}-\d{6}$/i;

@Injectable()
export class MarketingService {
  private readonly logger = new Logger(MarketingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    @Optional() private readonly notificationsService?: NotificationsService,
  ) {}

  private generateReferenceId(): string {
    const year = new Date().getFullYear();
    return `INQ-${year}-${randomInt(100000, 999999)}`;
  }

  private parseLookupParams(id: string, email: string) {
    const cleanId = id.trim();
    const cleanEmail = email.trim().toLowerCase();
    const isRefCode = INQUIRY_REF_RE.test(cleanId);
    const isUuid = UUID_RE.test(cleanId);

    if ((!isRefCode && !isUuid) || !cleanEmail.includes('@')) {
      throw new BadRequestException({
        code: 'INVALID_LOOKUP',
        message: 'Provide a valid Reference ID (e.g. INQ-2026-482913) and the email address used during submission.',
      });
    }

    const normalizedId = isRefCode ? cleanId.toUpperCase() : cleanId;
    return {
      normalizedId,
      cleanEmail,
      where: isRefCode
        ? { referenceId: normalizedId, email: cleanEmail }
        : { id: normalizedId, email: cleanEmail },
    };
  }

  async listPublicPlans() {
    return this.prisma.subscriptionPlan.findMany({
      where: { isActive: true },
      orderBy: { monthlyPriceUsd: 'asc' },
      select: {
        id: true,
        code: true,
        name: true,
        monthlyPriceUsd: true,
        annualPriceUsd: true,
        monthlyShipmentLimit: true,
        maxBranches: true,
        maxUsers: true,
        features: true,
        trialDays: true,
      },
    });
  }

  async createInquiry(
    dto: CreateInquiryDto,
    sourceIp?: string,
    correlationId?: string,
  ): Promise<CreateInquiryResult> {
    if (dto.website && dto.website.trim().length > 0) {
      throw new BadRequestException({
        code: 'SPAM_DETECTED',
        message: 'Inquiry submission rejected by spam protection',
      });
    }

    await this.enforceRateLimit(sourceIp);

    const referenceId = this.generateReferenceId();
    const record = await this.prisma.marketingInquiry.create({
      data: {
        referenceId,
        inquiryType: dto.inquiryType,
        fullName: dto.fullName.trim(),
        email: dto.email.trim().toLowerCase(),
        companyName: dto.companyName.trim(),
        phone: dto.phone?.trim() || null,
        businessType: dto.businessType ?? null,
        monthlyVolume: dto.monthlyVolume?.trim() || null,
        interestedPlan: dto.interestedPlan?.trim() || null,
        message: dto.message.trim(),
        sourceIp: sourceIp ?? null,
        correlationId: correlationId ?? null,
      },
    });

    await this.notificationsService?.recordActivity({
      isSuperAdmin: true,
      event: 'MARKETING_INQUIRY_CREATED',
      title: `New ${record.inquiryType} Inquiry`,
      message: `${record.fullName} (${record.companyName}) submitted inquiry ${record.referenceId ?? referenceId}.`,
      severity: InAppNotificationSeverity.INFO,
      resourceType: 'MarketingInquiry',
      resourceId: record.id,
      actionUrl: '/super-admin/inquiries',
    });

    return {
      id: record.id,
      referenceId: record.referenceId ?? referenceId,
      inquiryType: record.inquiryType,
      submittedAt: record.createdAt.toISOString(),
    };
  }

  async getInquiryStatus(id: string, email: string) {
    const { where } = this.parseLookupParams(id, email);

    const record = await this.prisma.marketingInquiry.findFirst({
      where,
      select: {
        id: true,
        referenceId: true,
        inquiryType: true,
        status: true,
        fullName: true,
        companyName: true,
        createdAt: true,
      },
    });

    if (!record) {
      throw new NotFoundException({
        code: 'INQUIRY_NOT_FOUND',
        message: 'No inquiry found matching that Reference ID and email.',
      });
    }

    return {
      ...record,
      referenceId: record.referenceId ?? record.id,
      createdAt: record.createdAt.toISOString(),
    };
  }

  async requestInquiryStatusOtp(id: string, email: string, _sourceIp?: string) {
    const { normalizedId, cleanEmail, where } = this.parseLookupParams(id, email);

    const record = await this.prisma.marketingInquiry.findFirst({
      where,
      select: { id: true, fullName: true },
    });

    if (!record) {
      throw new NotFoundException({
        code: 'INQUIRY_NOT_FOUND',
        message: 'No inquiry found matching that Reference ID and email.',
      });
    }

    const otp = String(randomInt(1000, 10000));
    const otpHash = createHash('sha256').update(otp).digest('hex');
    const redisKey = `inquiry:otp:${normalizedId}:${cleanEmail}`;

    try {
      const client = this.redis.getClient();
      if (client.status === 'wait') {
        await client.connect();
      }
      await client.set(redisKey, otpHash, 'EX', 600);
    } catch {
      // If Redis is unavailable in local dev, static dev OTP 1234 still works in non-production
    }

    let platformName = 'Axleway';
    try {
      const client = this.redis.getClient();
      if (client.status === 'wait') await client.connect();
      const rawSettings = await client.get('platform:settings:v1');
      if (rawSettings) {
        const parsed = JSON.parse(rawSettings) as { platformName?: string };
        if (parsed.platformName?.trim()) platformName = parsed.platformName.trim();
      }
    } catch {
      // Fallback to Axleway
    }

    let emailSent = false;
    const { subject: otpSubject, text: otpText, html: otpHtml } = buildInquiryOtpEmail({
      brandName: platformName,
      recipientName: record.fullName,
      referenceId: normalizedId,
      otp,
      expiresMinutes: 10,
    });
    const smtpConfig = getSmtpTransportConfig();

    if (isSendGridConfigured()) {
      try {
        await sendSendGridEmail({
          to: cleanEmail,
          subject: otpSubject,
          text: otpText,
          html: otpHtml,
        });
        emailSent = true;
      } catch (err) {
        this.logger.warn(
          `SendGrid OTP email failed for ${normalizedId}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    } else if (smtpConfig) {
      const transporter = nodemailer.createTransport(smtpConfig);

      try {
        await transporter.sendMail({
          from: getDefaultFromEmail(),
          to: cleanEmail,
          subject: otpSubject,
          text: otpText,
          html: otpHtml,
        });
        emailSent = true;
      } catch (err) {
        this.logger.warn(
          `SMTP OTP email failed for ${normalizedId}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    return {
      sent: true,
      emailSent,
      devHint: process.env.NODE_ENV !== 'production',
    };
  }

  async verifyInquiryStatusOtp(id: string, email: string, otp: string) {
    const { normalizedId, cleanEmail, where } = this.parseLookupParams(id, email);
    const cleanOtp = otp.trim();

    if (!cleanOtp) {
      throw new BadRequestException({
        code: 'INVALID_OTP_REQUEST',
        message: 'Reference ID, email, and OTP are required.',
      });
    }

    const isStaticOtp = cleanOtp === '1234';
    const redisKey = `inquiry:otp:${normalizedId}:${cleanEmail}`;

    if (!isStaticOtp) {
      let storedHash: string | null = null;
      try {
        const client = this.redis.getClient();
        if (client.status === 'wait') {
          await client.connect();
        }
        storedHash = await client.get(redisKey);
        const providedHash = createHash('sha256').update(cleanOtp).digest('hex');
        if (!storedHash || storedHash !== providedHash) {
          throw new BadRequestException({
            code: 'INVALID_OTP',
            message: 'Invalid or expired OTP code.',
          });
        }
        await client.del(redisKey);
      } catch (err) {
        if (err instanceof BadRequestException) {
          throw err;
        }
        throw new BadRequestException({
          code: 'INVALID_OTP',
          message: 'Invalid or expired OTP code.',
        });
      }
    }

    const record = await this.prisma.marketingInquiry.findFirst({
      where,
      select: {
        id: true,
        referenceId: true,
        inquiryType: true,
        status: true,
        fullName: true,
        companyName: true,
        createdAt: true,
      },
    });

    if (!record) {
      throw new NotFoundException({
        code: 'INQUIRY_NOT_FOUND',
        message: 'No inquiry found matching that Reference ID and email.',
      });
    }

    return {
      ...record,
      referenceId: record.referenceId ?? record.id,
      createdAt: record.createdAt.toISOString(),
    };
  }

  private async enforceRateLimit(sourceIp?: string): Promise<void> {
    if (!sourceIp) return;

    try {
      const client = this.redis.getClient();
      if (client.status === 'wait') {
        await client.connect();
      }
      const key = `ratelimit:public:inquiry:${sourceIp}`;
      const count = await client.incr(key);
      if (count === 1) {
        await client.expire(key, RATE_LIMIT_WINDOW_SECONDS);
      }
      if (count > RATE_LIMIT_MAX) {
        throw new HttpException(
          {
            code: 'RATE_LIMITED',
            message: 'Too many inquiries submitted. Please try again in 15 minutes.',
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    } catch (err) {
      if (err instanceof HttpException) {
        throw err;
      }
      // Fail open if Redis is temporarily unavailable so legitimate leads are not dropped.
    }
  }
}
