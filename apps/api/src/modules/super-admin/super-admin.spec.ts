import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ShipmentStatus, TenantStatus } from '@prisma/client';
import { PlatformAdminGuard } from '../../common/guards/platform-admin.guard';
import type { PrismaService } from '../../database/prisma.service';
import { BranchesService } from '../branches/branches.service';
import { CompanyService } from '../companies/company.service';
import { SuperAdminService } from './super-admin.service';

describe('Phase 3 — Super Admin, Company & Branch Isolation', () => {
  it('PlatformAdminGuard blocks company-admin users from Super Admin routes', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(true),
    } as unknown as Reflector;
    const guard = new PlatformAdminGuard(reflector);

    const ctx = {
      getHandler: jest.fn(),
      getClass: jest.fn(),
      switchToHttp: () => ({
        getRequest: () => ({
          user: { id: 'u1', tenantId: 't1', isPlatformAdmin: false },
        }),
      }),
    } as unknown as ExecutionContext;

    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('SuperAdminService suspends a tenant and revokes all active tenant sessions', async () => {
    const tenantUpdate = jest
      .fn()
      .mockResolvedValue({ id: 't1', name: 'MetroExpress', status: TenantStatus.SUSPENDED });
    const sessionUpdateMany = jest.fn().mockResolvedValue({ count: 3 });
    const activityCreate = jest.fn();

    const prisma = {
      tenant: { findUnique: jest.fn().mockResolvedValue({ id: 't1', name: 'MetroExpress' }) },
      $transaction: jest.fn(async (cb) =>
        cb({
          tenant: { update: tenantUpdate },
          userSession: { updateMany: sessionUpdateMany },
          platformActivity: { create: activityCreate },
        }),
      ),
    } as unknown as PrismaService;

    const service = new SuperAdminService(prisma);
    const result = await service.setTenantStatus('sa-1', 't1', TenantStatus.SUSPENDED);

    expect(result.status).toBe(TenantStatus.SUSPENDED);
    expect(sessionUpdateMany).toHaveBeenCalledWith({
      where: { tenantId: 't1', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    expect(activityCreate).toHaveBeenCalled();
  });

  it('CompanyService aggregates real shipment counts and alerts', async () => {
    const tx = {
      shipment: {
        groupBy: jest.fn().mockResolvedValue([
          { status: ShipmentStatus.DELIVERED, _count: { _all: 5 } },
          { status: ShipmentStatus.FAILED_DELIVERY, _count: { _all: 2 } },
          { status: ShipmentStatus.RTO, _count: { _all: 1 } },
        ]),
        findMany: jest.fn().mockResolvedValue([]),
      },
      auditLog: { findMany: jest.fn().mockResolvedValue([]) },
      hub: { count: jest.fn().mockResolvedValue(0) },
      branch: { count: jest.fn().mockResolvedValue(0) },
    };

    const prisma = {
      withTenant: jest.fn(async (_tid: string, fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
    } as unknown as PrismaService;

    const service = new CompanyService(prisma);
    const dashboard = await service.getDashboard('t1', ['shipments:view', 'audit:view']);

    expect(dashboard.kpis?.totalShipments).toBe(8);
    expect(dashboard.kpis?.delivered).toBe(5);
    expect(dashboard.kpis?.failedDeliveries).toBe(2);
    expect(dashboard.kpis?.rto).toBe(1);
    expect(dashboard.operationalAlerts.length).toBe(2);

    const restricted = await service.getDashboard('t1', []);
    expect(restricted.kpis).toBeNull();
    expect(restricted.recentActivity).toEqual([]);
  });

  it('BranchesService blocks cross-tenant branch access', async () => {
    const tx = {
      branch: { findFirst: jest.fn().mockResolvedValue(null) },
    };
    const prisma = {
      withTenant: jest.fn(async (_tid: string, fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
    } as unknown as PrismaService;

    const service = new BranchesService(prisma);
    await expect(service.getBranchDetail('tenant-a', 'branch-in-tenant-b')).rejects.toThrow(
      NotFoundException,
    );
  });
});
