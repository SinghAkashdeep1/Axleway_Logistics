import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import type { AuthUserProfile } from '@logistics/shared-types';
import {
  InAppNotificationSeverity,
  NotificationChannel,
  NotificationStatus,
  Prisma,
} from '@prisma/client';
import { Queue } from 'bullmq';
import { PrismaService } from '../../database/prisma.service';
import {
  CreateNotificationTemplateDto,
  DispatchNotificationDto,
  ListInAppNotificationsQueryDto,
  ListNotificationLogsQueryDto,
} from './dto/notifications.dto';
import {
  EmailNotificationAdapter,
  NotificationProviderAdapter,
  SmsNotificationAdapter,
  WhatsappNotificationAdapter,
} from './notification-adapters';

export const NOTIFICATIONS_QUEUE_NAME = 'logistics.notifications';

export interface RecordActivityNotificationParams {
  tenantId?: string | null;
  userId?: string | null;
  actorUserId?: string | null;
  isSuperAdmin?: boolean;
  event: string;
  title: string;
  message: string;
  severity?: InAppNotificationSeverity;
  resourceType?: string | null;
  resourceId?: string | null;
  actionUrl?: string | null;
  metadata?: Record<string, unknown> | null;
}

@Injectable()
export class NotificationsService implements OnModuleDestroy {
  private readonly logger = new Logger(NotificationsService.name);
  private queue: Queue | null = null;
  private readonly adapters: Map<NotificationChannel, NotificationProviderAdapter>;

  constructor(
    private readonly prisma: PrismaService,
    emailAdapter: EmailNotificationAdapter,
    smsAdapter: SmsNotificationAdapter,
    whatsappAdapter: WhatsappNotificationAdapter,
  ) {
    this.adapters = new Map<NotificationChannel, NotificationProviderAdapter>([
      [NotificationChannel.EMAIL, emailAdapter],
      [NotificationChannel.SMS, smsAdapter],
      [NotificationChannel.WHATSAPP, whatsappAdapter],
    ]);
  }

  private getQueue(): Queue {
    if (!this.queue) {
      this.queue = new Queue(NOTIFICATIONS_QUEUE_NAME, {
        connection: {
          url: process.env.REDIS_URL || 'redis://localhost:6379',
          maxRetriesPerRequest: null,
        },
      });
    }
    return this.queue;
  }

  async onModuleDestroy() {
    if (this.queue) {
      await this.queue.close();
      this.queue = null;
    }
  }

  renderTemplateText(template: string, variables: Record<string, string | number> = {}): string {
    return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
      const val = variables[key];
      return val !== undefined && val !== null ? String(val) : '';
    });
  }

  async listTemplates(tenantId: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.notificationTemplate.findMany({
        where: { tenantId },
        orderBy: [{ event: 'asc' }, { channel: 'asc' }],
      }),
    );
  }

  async upsertTemplate(tenantId: string, dto: CreateNotificationTemplateDto) {
    const code = dto.code.trim().toUpperCase();
    const event = dto.event.trim().toUpperCase();
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.notificationTemplate.upsert({
        where: {
          tenantId_code_channel: {
            tenantId,
            code,
            channel: dto.channel,
          },
        },
        update: {
          name: dto.name.trim(),
          event,
          subject: dto.subject?.trim() || null,
          bodyTemplate: dto.bodyTemplate,
          isActive: dto.isActive ?? true,
        },
        create: {
          tenantId,
          code,
          name: dto.name.trim(),
          event,
          channel: dto.channel,
          subject: dto.subject?.trim() || null,
          bodyTemplate: dto.bodyTemplate,
          isActive: dto.isActive ?? true,
        },
      }),
    );
  }

  async listLogs(tenantId: string, query: ListNotificationLogsQueryDto) {
    const where: Prisma.NotificationLogWhereInput = {
      tenantId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.channel ? { channel: query.channel } : {}),
      ...(query.event ? { event: query.event.trim().toUpperCase() } : {}),
    };

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.notificationLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    );
  }

  async enqueueNotification(tenantId: string, dto: DispatchNotificationDto) {
    const event = dto.event.trim().toUpperCase();
    const templateCode = (dto.templateCode || event).trim().toUpperCase();

    if (dto.idempotencyKey) {
      const existing = await this.prisma.withTenant(tenantId, (tx) =>
        tx.notificationLog.findFirst({
          where: { tenantId, idempotencyKey: dto.idempotencyKey },
        }),
      );
      if (existing) {
        return { log: existing, deduplicated: true };
      }
    }

    const log = await this.prisma.withTenant(tenantId, async (tx) => {
      const template = await tx.notificationTemplate.findFirst({
        where: {
          tenantId,
          channel: dto.channel,
          isActive: true,
          OR: [{ code: templateCode }, { event }],
        },
      });

      const vars = dto.variables ?? {};
      const subject = template?.subject
        ? this.renderTemplateText(template.subject, vars)
        : `[${event}] Logistics Notification`;
      const renderedBody = template
        ? this.renderTemplateText(template.bodyTemplate, vars)
        : `Event ${event} notification`;

      return tx.notificationLog.create({
        data: {
          tenantId,
          event,
          channel: dto.channel,
          templateCode: template?.code ?? templateCode,
          recipient: dto.recipient.trim(),
          subject: dto.channel === NotificationChannel.EMAIL ? subject : null,
          renderedBody,
          status: NotificationStatus.QUEUED,
          attempt: 0,
          maxAttempts: 5,
          idempotencyKey: dto.idempotencyKey || null,
        },
      });
    });

    await this.getQueue().add(
      event,
      { logId: log.id, tenantId },
      {
        attempts: 5,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: 500,
        removeOnFail: false,
        ...(dto.idempotencyKey ? { jobId: dto.idempotencyKey } : {}),
      },
    );

    return { log, deduplicated: false };
  }

  async processDeliveryAttempt(
    tenantId: string,
    logId: string,
    attemptNumber: number,
    adapterOverride?: NotificationProviderAdapter,
  ) {
    const log = await this.prisma.withTenant(tenantId, (tx) =>
      tx.notificationLog.findFirst({
        where: { id: logId, tenantId },
      }),
    );
    if (!log) {
      return null;
    }

    const adapter = adapterOverride ?? this.adapters.get(log.channel);
    if (!adapter) {
      throw new Error(`No adapter configured for channel ${log.channel}`);
    }

    try {
      const result = await adapter.send({
        recipient: log.recipient,
        subject: log.subject,
        body: log.renderedBody,
      });

      return this.prisma.withTenant(tenantId, (tx) =>
        tx.notificationLog.update({
          where: { id: log.id },
          data: {
            status: NotificationStatus.SENT,
            attempt: attemptNumber,
            providerRef: result.providerRef,
            failureReason: null,
            sentAt: new Date(),
          },
        }),
      );
    } catch (err) {
      const reason = err instanceof Error ? err.message.slice(0, 480) : 'Provider error';
      const isDeadLetter = attemptNumber >= log.maxAttempts;

      await this.prisma.withTenant(tenantId, (tx) =>
        tx.notificationLog.update({
          where: { id: log.id },
          data: {
            status: isDeadLetter ? NotificationStatus.DEAD_LETTER : NotificationStatus.FAILED,
            attempt: attemptNumber,
            failureReason: reason,
          },
        }),
      );

      throw err;
    }
  }

  async recordActivity(params: RecordActivityNotificationParams): Promise<void> {
    try {
      const data: Prisma.InAppNotificationUncheckedCreateInput = {
        tenantId: params.tenantId ?? null,
        userId: params.userId ?? null,
        actorUserId: params.actorUserId ?? null,
        isSuperAdmin: Boolean(params.isSuperAdmin),
        event: params.event.trim().toUpperCase().slice(0, 80),
        title: params.title.trim().slice(0, 180),
        message: params.message.trim().slice(0, 500),
        severity: params.severity ?? InAppNotificationSeverity.INFO,
        resourceType: params.resourceType?.slice(0, 64) ?? null,
        resourceId: params.resourceId?.slice(0, 100) ?? null,
        actionUrl: params.actionUrl?.slice(0, 255) ?? null,
        metadata: params.metadata
          ? (params.metadata as Prisma.InputJsonValue)
          : Prisma.JsonNull,
      };

      if (params.tenantId && !params.isSuperAdmin) {
        await this.prisma.withTenant(params.tenantId, (tx) =>
          tx.inAppNotification.create({ data }),
        );
      } else {
        await this.prisma.inAppNotification.create({ data });
      }
    } catch (err) {
      this.logger.warn(
        `Failed to record activity notification (${params.event}): ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }

  private buildInAppScopeWhere(
    user: AuthUserProfile,
    unreadOnly = false,
  ): Prisma.InAppNotificationWhereInput {
    const readFilter = unreadOnly ? { isRead: false } : {};
    if (user.isPlatformAdmin) {
      return {
        isSuperAdmin: true,
        ...readFilter,
      };
    }
    return {
      tenantId: user.tenantId,
      isSuperAdmin: false,
      OR: [{ userId: null }, { userId: user.id }],
      ...readFilter,
    };
  }

  async listInAppNotifications(
    user: AuthUserProfile,
    query: ListInAppNotificationsQueryDto,
  ) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(query.limit) || 20));
    const skip = (page - 1) * limit;
    const unreadOnly = query.unreadOnly === 'true' || query.unreadOnly === '1';

    const where = this.buildInAppScopeWhere(user, unreadOnly);
    const unreadWhere = this.buildInAppScopeWhere(user, true);

    const runQuery = async (client: Prisma.TransactionClient | PrismaService) => {
      const [items, total, unreadCount] = await Promise.all([
        client.inAppNotification.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
        }),
        client.inAppNotification.count({ where }),
        client.inAppNotification.count({ where: unreadWhere }),
      ]);

      return { items, total, unreadCount, page, limit };
    };

    if (user.isPlatformAdmin) {
      return runQuery(this.prisma);
    }
    return this.prisma.withTenant(user.tenantId, (tx) => runQuery(tx));
  }

  async getUnreadCount(user: AuthUserProfile): Promise<{ unreadCount: number }> {
    const where = this.buildInAppScopeWhere(user, true);
    const unreadCount = user.isPlatformAdmin
      ? await this.prisma.inAppNotification.count({ where })
      : await this.prisma.withTenant(user.tenantId, (tx) =>
          tx.inAppNotification.count({ where }),
        );
    return { unreadCount };
  }

  async markInAppAsRead(user: AuthUserProfile, id: string) {
    const where: Prisma.InAppNotificationWhereInput = {
      id,
      ...this.buildInAppScopeWhere(user, false),
    };
    const data = { isRead: true, readAt: new Date() };

    if (user.isPlatformAdmin) {
      await this.prisma.inAppNotification.updateMany({ where, data });
    } else {
      await this.prisma.withTenant(user.tenantId, (tx) =>
        tx.inAppNotification.updateMany({ where, data }),
      );
    }
    return { id, isRead: true };
  }

  async markAllInAppAsRead(user: AuthUserProfile) {
    const where = this.buildInAppScopeWhere(user, true);
    const data = { isRead: true, readAt: new Date() };

    const result = user.isPlatformAdmin
      ? await this.prisma.inAppNotification.updateMany({ where, data })
      : await this.prisma.withTenant(user.tenantId, (tx) =>
          tx.inAppNotification.updateMany({ where, data }),
        );

    return { updatedCount: result.count };
  }
}
