import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';

export interface RecordAuditParams {
  tenantId: string;
  actorUserId?: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  beforeData?: unknown;
  afterData?: unknown;
  correlationId?: string;
  ipAddress?: string;
  metadata?: unknown;
}

export interface ListAuditQuery {
  resourceType?: string;
  action?: string;
  actorUserId?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: string;
  limit?: string;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(params: RecordAuditParams) {
    return this.prisma.withTenant(params.tenantId, (tx) =>
      tx.auditLog.create({
        data: {
          tenantId: params.tenantId,
          actorUserId: params.actorUserId ?? null,
          action: params.action,
          resourceType: params.resourceType,
          resourceId: params.resourceId ?? null,
          beforeData: params.beforeData
            ? (params.beforeData as Prisma.InputJsonValue)
            : Prisma.JsonNull,
          afterData: params.afterData
            ? (params.afterData as Prisma.InputJsonValue)
            : Prisma.JsonNull,
          correlationId: params.correlationId ?? null,
          ipAddress: params.ipAddress ?? null,
          metadata: params.metadata ? (params.metadata as Prisma.InputJsonValue) : Prisma.JsonNull,
        },
      }),
    );
  }

  async listLogs(tenantId: string, query: ListAuditQuery) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 25));
    const skip = (page - 1) * limit;

    const createdAt: Prisma.DateTimeFilter = {};
    if (query.dateFrom) createdAt.gte = new Date(query.dateFrom);
    if (query.dateTo) createdAt.lte = new Date(query.dateTo);

    const where: Prisma.AuditLogWhereInput = {
      tenantId,
      ...(query.resourceType
        ? { resourceType: { equals: query.resourceType, mode: 'insensitive' } }
        : {}),
      ...(query.action ? { action: { contains: query.action, mode: 'insensitive' } } : {}),
      ...(query.actorUserId ? { actorUserId: query.actorUserId } : {}),
      ...(query.dateFrom || query.dateTo ? { createdAt } : {}),
    };

    return this.prisma.withTenant(tenantId, async (tx) => {
      const [items, total] = await Promise.all([
        tx.auditLog.findMany({
          where,
          include: {
            actorUser: {
              select: { id: true, email: true, firstName: true, lastName: true },
            },
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
        }),
        tx.auditLog.count({ where }),
      ]);

      return {
        items,
        meta: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
      };
    });
  }
}
