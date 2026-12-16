import { BadRequestException, NotFoundException } from '@nestjs/common';
import { CodStatus, ExportFormat, ReportType, ShipmentStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { AuditService } from '../audit/audit.service';
import { ReportsService } from './reports.service';

describe('Phase 10: Analytics, Reports, Async Exports & Audit Trails', () => {
  const tenantA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

  function createMockPrisma(txOverrides: Record<string, unknown>) {
    return {
      withTenant: jest.fn(async (_tenantId: string, fn: (tx: unknown) => Promise<unknown>) =>
        fn(txOverrides),
      ),
    } as unknown as PrismaService;
  }

  function createMockRedis(cachedValue: string | null = null) {
    const client = {
      status: 'ready',
      get: jest.fn().mockResolvedValue(cachedValue),
      set: jest.fn().mockResolvedValue('OK'),
    };
    return {
      getClient: () => client,
      _client: client,
    } as unknown as RedisService & { _client: typeof client };
  }

  describe('ReportsService', () => {
    it('computes company analytics from DB aggregations and caches in Redis', async () => {
      const tx = {
        shipment: {
          count: jest.fn().mockResolvedValue(100),
          groupBy: jest
            .fn()
            .mockResolvedValueOnce([
              { status: ShipmentStatus.DELIVERED, _count: 75 },
              { status: ShipmentStatus.DELIVERY_FAILED, _count: 15 },
              { status: ShipmentStatus.RETURNED_TO_SENDER, _count: 10 },
            ])
            .mockResolvedValueOnce([{ hubId: 'hub-1', _count: 60 }]),
        },
        pickupRequest: {
          groupBy: jest.fn().mockResolvedValue([{ status: 'COMPLETED', _count: 90 }]),
        },
        shipmentInvoice: {
          aggregate: jest
            .fn()
            .mockResolvedValueOnce({ _sum: { totalUsd: 5400 } })
            .mockResolvedValueOnce({ _sum: { totalUsd: 1200 } }),
        },
        codRecord: {
          groupBy: jest.fn().mockResolvedValue([
            {
              status: CodStatus.PENDING,
              _sum: { codAmountUsd: 300, collectedAmountUsd: 0 },
              _count: 3,
            },
            {
              status: CodStatus.SETTLED,
              _sum: { codAmountUsd: 1500, collectedAmountUsd: 1500 },
              _count: 15,
            },
          ]),
        },
        deliveryAttempt: {
          groupBy: jest.fn().mockResolvedValue([]),
        },
        shipmentException: {
          groupBy: jest.fn().mockResolvedValue([{ exceptionType: 'DAMAGED', _count: 2 }]),
        },
        deliveryZone: {
          count: jest.fn().mockResolvedValue(4),
        },
        $queryRaw: jest
          .fn()
          .mockResolvedValue([{ bucket: new Date('2026-12-10T00:00:00Z'), count: 12n }]),
      };

      const redis = createMockRedis(null);
      const service = new ReportsService(createMockPrisma(tx), redis);

      const analytics = (await service.getCompanyAnalytics(tenantA, {
        granularity: 'day',
        branchId: '11111111-1111-4111-8111-111111111111',
      })) as {
        totalShipments: number;
        deliveryPerformance: {
          deliveredCount: number;
          failedDeliveryCount: number;
          rtoCount: number;
          deliverySuccessRate: number;
        };
        revenueSummary: { paidRevenueUsd: number; outstandingUsd: number };
        codOverview: { settledUsd: number };
      };

      expect(analytics.totalShipments).toBe(100);
      expect(analytics.deliveryPerformance.deliveredCount).toBe(75);
      expect(analytics.deliveryPerformance.failedDeliveryCount).toBe(15);
      expect(analytics.deliveryPerformance.rtoCount).toBe(10);
      // 75 / (75 + 15) = 83.33%
      expect(analytics.deliveryPerformance.deliverySuccessRate).toBe(83.33);
      expect(analytics.revenueSummary.paidRevenueUsd).toBe(5400);
      expect(analytics.codOverview.settledUsd).toBe(1500);
      expect(redis._client.set).toHaveBeenCalledTimes(1);
    });

    it('enqueues async export job to BullMQ and blocks download until COMPLETED', async () => {
      const queueAddMock = jest.fn().mockResolvedValue({ id: 'exp-1' });
      const tx = {
        exportJob: {
          create: jest.fn().mockResolvedValue({
            id: 'exp-1',
            tenantId: tenantA,
            reportType: ReportType.SHIPMENTS,
            format: ExportFormat.XLSX,
            status: 'PENDING',
          }),
          findFirst: jest
            .fn()
            .mockResolvedValueOnce({ id: 'exp-1', tenantId: tenantA, status: 'PENDING' })
            .mockResolvedValueOnce(null),
        },
      };

      const service = new ReportsService(createMockPrisma(tx), createMockRedis());
      (service as unknown as { exportQueue: { add: jest.Mock; close: jest.Mock } }).exportQueue = {
        add: queueAddMock,
        close: jest.fn(),
      };

      const job = await service.createExportJob(tenantA, 'user-1', {
        reportType: ReportType.SHIPMENTS,
        format: ExportFormat.XLSX,
      });

      expect(job.status).toBe('PENDING');
      expect(queueAddMock).toHaveBeenCalledWith(
        'GENERATE_REPORT_EXPORT',
        expect.objectContaining({
          exportJobId: 'exp-1',
          tenantId: tenantA,
          format: ExportFormat.XLSX,
        }),
        expect.any(Object),
      );

      await expect(service.getExportDownload(tenantA, 'exp-1')).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.getExportDownload('tenant-b', 'exp-1')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('AuditService', () => {
    it('records append-only audit trail entries with beforeData and afterData', async () => {
      const tx = {
        auditLog: {
          create: jest.fn().mockResolvedValue({
            id: 'aud-1',
            tenantId: tenantA,
            action: 'ROLE_UPDATED',
            resourceType: 'ROLE',
          }),
          findMany: jest.fn().mockResolvedValue([{ id: 'aud-1', action: 'ROLE_UPDATED' }]),
          count: jest.fn().mockResolvedValue(1),
        },
      };

      const audit = new AuditService(createMockPrisma(tx));
      const entry = await audit.record({
        tenantId: tenantA,
        actorUserId: 'user-1',
        action: 'ROLE_UPDATED',
        resourceType: 'ROLE',
        resourceId: 'role-1',
        beforeData: { permissions: ['shipments:view'] },
        afterData: { permissions: ['shipments:view', 'shipments:create'] },
      });

      expect(entry.action).toBe('ROLE_UPDATED');
      const listed = await audit.listLogs(tenantA, { resourceType: 'ROLE' });
      expect(listed.items).toHaveLength(1);
      expect(listed.meta.total).toBe(1);
    });
  });
});
