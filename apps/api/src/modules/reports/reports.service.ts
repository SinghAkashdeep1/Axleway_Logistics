import {
  BadRequestException,
  Injectable,
  NotFoundException,
  OnModuleDestroy,
} from '@nestjs/common';
import { CodStatus, InvoiceStatus, Prisma, ReportType, ShipmentStatus } from '@prisma/client';
import { Queue } from 'bullmq';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PrismaService } from '../../database/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { AnalyticsFilterDto, CreateExportJobDto } from './dto/reports.dto';

export const EXPORTS_QUEUE_NAME = 'logistics.exports';

@Injectable()
export class ReportsService implements OnModuleDestroy {
  private exportQueue: Queue | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  private getExportQueue(): Queue {
    if (!this.exportQueue) {
      this.exportQueue = new Queue(EXPORTS_QUEUE_NAME, {
        connection: {
          url: process.env.REDIS_URL || 'redis://localhost:6379',
          maxRetriesPerRequest: null,
        },
      });
    }
    return this.exportQueue;
  }

  async onModuleDestroy() {
    if (this.exportQueue) {
      await this.exportQueue.close();
      this.exportQueue = null;
    }
  }

  private buildShipmentWhere(
    tenantId: string,
    filter: AnalyticsFilterDto,
  ): Prisma.ShipmentWhereInput {
    const createdAt: Prisma.DateTimeFilter = {};
    if (filter.dateFrom) createdAt.gte = new Date(filter.dateFrom);
    if (filter.dateTo) createdAt.lte = new Date(filter.dateTo);

    return {
      tenantId,
      ...(filter.branchId ? { branchId: filter.branchId } : {}),
      ...(filter.hubId ? { hubId: filter.hubId } : {}),
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.customerId ? { customerId: filter.customerId } : {}),
      ...(filter.dateFrom || filter.dateTo ? { createdAt } : {}),
    };
  }

  async getCompanyAnalytics(tenantId: string, filter: AnalyticsFilterDto) {
    const cacheKey = `analytics:${tenantId}:${createHash('sha1')
      .update(JSON.stringify(filter))
      .digest('hex')}`;

    try {
      const client = this.redis.getClient();
      if (client.status === 'ready') {
        const cached = await client.get(cacheKey);
        if (cached) return JSON.parse(cached) as Record<string, unknown>;
      }
    } catch {
      // Fallback to DB query if Redis is unavailable
    }

    const shipmentWhere = this.buildShipmentWhere(tenantId, filter);
    const granularity = filter.granularity ?? 'day';
    const truncUnit = granularity === 'month' ? 'month' : granularity === 'week' ? 'week' : 'day';

    const result = await this.prisma.withTenant(tenantId, async (tx) => {
      const [
        totalShipments,
        statusGroups,
        pickupGroups,
        paidRevenueAgg,
        openRevenueAgg,
        codGroups,
        hubGroups,
        agentAttemptGroups,
        exceptionGroups,
        zonesCount,
        trends,
      ] = await Promise.all([
        tx.shipment.count({ where: shipmentWhere }),
        tx.shipment.groupBy({
          by: ['status'],
          where: shipmentWhere,
          _count: true,
        }),
        tx.pickupRequest.groupBy({
          by: ['status'],
          where: { tenantId },
          _count: true,
        }),
        tx.shipmentInvoice.aggregate({
          where: { tenantId, status: InvoiceStatus.PAID },
          _sum: { totalUsd: true },
        }),
        tx.shipmentInvoice.aggregate({
          where: { tenantId, status: InvoiceStatus.ISSUED },
          _sum: { totalUsd: true },
        }),
        tx.codRecord.groupBy({
          by: ['status'],
          where: { tenantId },
          _sum: { codAmountUsd: true, collectedAmountUsd: true },
          _count: true,
        }),
        tx.shipment.groupBy({
          by: ['hubId'],
          where: { ...shipmentWhere, hubId: { not: null } },
          _count: true,
        }),
        tx.deliveryAttempt.groupBy({
          by: ['agentId', 'outcome'],
          where: {
            tenantId,
            ...(filter.agentId ? { agentId: filter.agentId } : {}),
          },
          _count: true,
        }),
        tx.shipmentException.groupBy({
          by: ['exceptionType'],
          where: { tenantId },
          _count: true,
        }),
        tx.deliveryZone.count({ where: { tenantId, isActive: true } }),
        tx.$queryRaw<Array<{ bucket: Date; count: bigint }>>(
          Prisma.sql`
            SELECT DATE_TRUNC(${truncUnit}, created_at) AS bucket, COUNT(*)::bigint AS count
            FROM shipments
            WHERE tenant_id = ${tenantId}::uuid
            GROUP BY bucket
            ORDER BY bucket DESC
            LIMIT 30
          `,
        ),
      ]);

      const countByStatus = new Map<ShipmentStatus, number>(
        statusGroups.map((g) => [g.status, g._count]),
      );
      const deliveredCount = countByStatus.get(ShipmentStatus.DELIVERED) ?? 0;
      const failedDeliveryCount = countByStatus.get(ShipmentStatus.DELIVERY_FAILED) ?? 0;
      const rtoCount =
        (countByStatus.get(ShipmentStatus.RETURN_INITIATED) ?? 0) +
        (countByStatus.get(ShipmentStatus.RETURNING_TO_ORIGIN) ?? 0) +
        (countByStatus.get(ShipmentStatus.RETURNED_TO_SENDER) ?? 0);

      const attemptTotal = deliveredCount + failedDeliveryCount;
      const deliverySuccessRate =
        attemptTotal > 0 ? Math.round((deliveredCount / attemptTotal) * 10000) / 100 : 0;
      const failedDeliveryRate =
        attemptTotal > 0 ? Math.round((failedDeliveryCount / attemptTotal) * 10000) / 100 : 0;

      const codMap = new Map(codGroups.map((g) => [g.status, g]));

      return {
        currency: 'USD',
        totalShipments,
        statusDistribution: statusGroups.map((g) => ({
          status: g.status,
          count: g._count,
        })),
        deliveryPerformance: {
          deliveredCount,
          failedDeliveryCount,
          rtoCount,
          deliverySuccessRate,
          failedDeliveryRate,
        },
        pickupPerformance: pickupGroups.map((g) => ({
          status: g.status,
          count: g._count,
        })),
        revenueSummary: {
          paidRevenueUsd: Number(paidRevenueAgg._sum.totalUsd ?? 0),
          outstandingUsd: Number(openRevenueAgg._sum.totalUsd ?? 0),
        },
        codOverview: {
          pendingUsd: Number(codMap.get(CodStatus.PENDING)?._sum.codAmountUsd ?? 0),
          collectedUsd: Number(codMap.get(CodStatus.COLLECTED)?._sum.collectedAmountUsd ?? 0),
          settledUsd: Number(codMap.get(CodStatus.SETTLED)?._sum.collectedAmountUsd ?? 0),
        },
        shipmentTrends: trends
          .map((t) => ({
            bucket:
              t.bucket instanceof Date ? t.bucket.toISOString().slice(0, 10) : String(t.bucket),
            count: Number(t.count),
          }))
          .reverse(),
        hubPerformance: hubGroups.map((g) => ({ hubId: g.hubId, shipmentCount: g._count })),
        agentPerformance: agentAttemptGroups.map((g) => ({
          agentId: g.agentId,
          outcome: g.outcome,
          count: g._count,
        })),
        exceptionTrends: exceptionGroups.map((g) => ({
          exceptionType: g.exceptionType,
          count: g._count,
        })),
        activeZonesCount: zonesCount,
      };
    });

    try {
      const client = this.redis.getClient();
      if (client.status === 'ready') {
        await client.set(cacheKey, JSON.stringify(result), 'EX', 60);
      }
    } catch {
      // Ignore cache write failures
    }

    return result;
  }

  async getSuperAdminAnalytics() {
    const [
      tenantStatusGroups,
      subscriptionGroups,
      totalShipments,
      totalUsers,
      totalBranches,
      recentActivity,
      subscriptionInvoicesAgg,
    ] = await Promise.all([
      this.prisma.tenant.groupBy({ by: ['status'], _count: true }),
      this.prisma.tenantSubscription.groupBy({ by: ['planName', 'status'], _count: true }),
      this.prisma.shipment.count(),
      this.prisma.user.count(),
      this.prisma.branch.count(),
      this.prisma.platformActivity.findMany({
        orderBy: { createdAt: 'desc' },
        take: 25,
        include: { targetTenant: { select: { id: true, name: true } } },
      }),
      this.prisma.subscriptionInvoice.aggregate({
        _sum: { amountUsd: true },
        _count: true,
      }),
    ]);

    return {
      tenantRegistrationsByStatus: tenantStatusGroups.map((g) => ({
        status: g.status,
        count: g._count,
      })),
      subscriptionDistribution: subscriptionGroups.map((g) => ({
        planName: g.planName,
        status: g.status,
        count: g._count,
      })),
      platformUsage: {
        totalShipments,
        totalUsers,
        totalBranches,
        subscriptionInvoicesCount: subscriptionInvoicesAgg._count,
        subscriptionRevenueUsd: Number(subscriptionInvoicesAgg._sum.amountUsd ?? 0),
      },
      recentActivity,
    };
  }

  async getReportPreview(tenantId: string, reportType: ReportType, filter: AnalyticsFilterDto) {
    const where = this.buildShipmentWhere(tenantId, filter);
    return this.prisma.withTenant(tenantId, async (tx) => {
      switch (reportType) {
        case ReportType.SHIPMENTS:
        case ReportType.OPERATIONAL:
          return tx.shipment.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            take: 50,
            select: {
              id: true,
              shipmentRef: true,
              trackingNumber: true,
              status: true,
              selectedService: true,
              paymentType: true,
              originCity: true,
              destinationCity: true,
              weightLbs: true,
              createdAt: true,
            },
          });
        case ReportType.DELIVERIES:
          return tx.deliveryAttempt.findMany({
            where: { tenantId, ...(filter.agentId ? { agentId: filter.agentId } : {}) },
            orderBy: { attemptedAt: 'desc' },
            take: 50,
          });
        case ReportType.RETURNS:
          return tx.shipment.findMany({
            where: {
              ...where,
              status: {
                in: [
                  ShipmentStatus.RETURN_INITIATED,
                  ShipmentStatus.RETURNING_TO_ORIGIN,
                  ShipmentStatus.RETURNED_TO_SENDER,
                ],
              },
            },
            orderBy: { updatedAt: 'desc' },
            take: 50,
          });
        case ReportType.COD:
          return tx.codRecord.findMany({
            where: { tenantId },
            orderBy: { createdAt: 'desc' },
            take: 50,
          });
        case ReportType.SUBSCRIPTIONS:
          return tx.subscriptionInvoice.findMany({
            where: { tenantId },
            orderBy: { createdAt: 'desc' },
            take: 50,
          });
      }
    });
  }

  async createExportJob(tenantId: string, userId: string, dto: CreateExportJobDto) {
    const filters = {
      dateFrom: dto.dateFrom,
      dateTo: dto.dateTo,
      branchId: dto.branchId,
      hubId: dto.hubId,
      status: dto.status,
      customerId: dto.customerId,
    };

    const jobRecord = await this.prisma.withTenant(tenantId, (tx) =>
      tx.exportJob.create({
        data: {
          tenantId,
          requestedById: userId,
          reportType: dto.reportType,
          format: dto.format,
          filters: filters as Prisma.InputJsonValue,
          status: 'PENDING',
        },
      }),
    );

    await this.getExportQueue().add(
      'GENERATE_REPORT_EXPORT',
      {
        exportJobId: jobRecord.id,
        tenantId,
        reportType: dto.reportType,
        format: dto.format,
        filters,
      },
      {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: 200,
      },
    );

    return jobRecord;
  }

  async listExportJobs(tenantId: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.exportJob.findMany({
        where: { tenantId },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
    );
  }

  async getExportDownload(tenantId: string, exportId: string) {
    const job = await this.prisma.withTenant(tenantId, (tx) =>
      tx.exportJob.findFirst({
        where: { id: exportId, tenantId },
      }),
    );
    if (!job) throw new NotFoundException('Export job not found');
    if (job.status !== 'COMPLETED' || !job.storagePath || !job.fileName) {
      throw new BadRequestException('Export file is not ready yet');
    }

    const buffer = await readFile(job.storagePath);
    const contentType =
      job.format === 'XLSX'
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : 'text/csv; charset=utf-8';
    return { buffer, fileName: job.fileName, contentType };
  }
}
