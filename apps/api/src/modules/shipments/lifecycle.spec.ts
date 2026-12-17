import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ExceptionStatus, ExceptionType, ShipmentStatus } from '@prisma/client';
import type { AuthUserProfile } from '@logistics/shared-types';
import type { PrismaService } from '../../database/prisma.service';
import type { TrackingGateway } from '../tracking/tracking.gateway';
import { ShipmentLifecycleService } from './shipment-lifecycle.service';

describe('Phase 5 — Shipment Lifecycle, Exceptions & Real-Time Broadcast', () => {
  const adminUser: AuthUserProfile = {
    id: 'u1',
    tenantId: 't1',
    tenantName: 'MetroExpress',
    tenantSlug: 'metroexpress-us',
    businessType: 'COURIER',
    employeeId: 'MET-0001',
    email: 'admin@metroexpress.us',
    firstName: 'Jordan',
    lastName: 'Hayes',
    phone: null,
    status: 'ACTIVE',
    isPlatformAdmin: false,
    emailVerifiedAt: null,
    roles: [],
    permissions: ['shipments:view', 'shipments:update', 'shipments:approve'],
    locations: [],
  };

  it('rejects invalid state transitions (e.g. SHIPMENT_CREATED -> DELIVERED)', async () => {
    const tx = {
      shipment: {
        findFirst: jest.fn().mockResolvedValue({
          id: 's1',
          tenantId: 't1',
          status: ShipmentStatus.SHIPMENT_CREATED,
          hubId: null,
        }),
      },
    };
    const prisma = {
      withTenant: jest.fn(async (_tid: string, fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
    } as unknown as PrismaService;
    const gateway = { broadcastLifecycleUpdate: jest.fn() } as unknown as TrackingGateway;

    const service = new ShipmentLifecycleService(prisma, gateway);
    await expect(
      service.transitionStatus(adminUser, 's1', {
        targetStatus: ShipmentStatus.DELIVERED,
        location: 'Newark Hub',
      }),
    ).rejects.toThrow(BadRequestException);
    expect(gateway.broadcastLifecycleUpdate).not.toHaveBeenCalled();
  });

  it('requires an exception reason for ON_HOLD or DELIVERY_FAILED transitions', async () => {
    const prisma = {} as PrismaService;
    const gateway = { broadcastLifecycleUpdate: jest.fn() } as unknown as TrackingGateway;
    const service = new ShipmentLifecycleService(prisma, gateway);

    await expect(
      service.transitionStatus(adminUser, 's1', {
        targetStatus: ShipmentStatus.ON_HOLD,
        location: 'Newark Hub',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('enforces hub location restrictions on shipment transitions', async () => {
    const restrictedUser: AuthUserProfile = {
      ...adminUser,
      locations: [
        { id: 'l1', locationType: 'HUB', locationId: 'hub-ewr', locationName: 'Newark Hub' },
      ],
    };
    const tx = {
      shipment: {
        findFirst: jest.fn().mockResolvedValue({
          id: 's1',
          tenantId: 't1',
          status: ShipmentStatus.PICKED_UP,
          hubId: 'hub-ord',
        }),
      },
    };
    const prisma = {
      withTenant: jest.fn(async (_tid: string, fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
    } as unknown as PrismaService;
    const gateway = { broadcastLifecycleUpdate: jest.fn() } as unknown as TrackingGateway;

    const service = new ShipmentLifecycleService(prisma, gateway);
    await expect(
      service.transitionStatus(restrictedUser, 's1', {
        targetStatus: ShipmentStatus.RECEIVED_AT_HUB,
        location: 'Chicago Hub',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('persists event, calculates ETA on PICKED_UP, and broadcasts only after commit', async () => {
    const tx = {
      shipment: {
        findFirst: jest.fn().mockResolvedValue({
          id: 's1',
          tenantId: 't1',
          trackingNumber: 'MEX-US-2026-0001',
          status: ShipmentStatus.PENDING_PICKUP,
          estimatedDeliveryAt: null,
          hubId: null,
        }),
        update: jest.fn().mockImplementation(async ({ data }) => ({
          id: 's1',
          tenantId: 't1',
          trackingNumber: 'MEX-US-2026-0001',
          status: data.status,
          estimatedDeliveryAt: data.estimatedDeliveryAt,
        })),
      },
      tenantOperationalSetting: {
        findUnique: jest.fn().mockResolvedValue({ slaTargetHours: 48 }),
      },
      shipmentEvent: {
        create: jest.fn().mockResolvedValue({
          id: 'ev-1',
          location: 'Newark Hub',
          description: 'Status updated to PICKED_UP',
          occurredAt: new Date('2026-12-10T09:00:00.000Z'),
        }),
      },
      shipmentHistory: { create: jest.fn() },
    };
    const prisma = {
      shipmentEvent: { findUnique: jest.fn().mockResolvedValue(null) },
      withTenant: jest.fn(async (_tid: string, fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
    } as unknown as PrismaService;
    const broadcastLifecycleUpdate = jest.fn();
    const gateway = { broadcastLifecycleUpdate } as unknown as TrackingGateway;

    const service = new ShipmentLifecycleService(prisma, gateway);
    const res = await service.transitionStatus(adminUser, 's1', {
      targetStatus: ShipmentStatus.PICKED_UP,
      location: 'Parañaque Hub',
      idempotencyKey: 'idem-1',
    });

    expect(res.deduplicated).toBe(false);
    expect(res.shipment?.estimatedDeliveryAt).toBeInstanceOf(Date);
    expect(broadcastLifecycleUpdate).toHaveBeenCalledWith(
      't1',
      expect.objectContaining({
        eventId: 'ev-1',
        previousStatus: ShipmentStatus.PENDING_PICKUP,
        newStatus: ShipmentStatus.PICKED_UP,
      }),
    );
  });

  it('deduplicates repeated transitions with the same idempotencyKey', async () => {
    const prisma = {
      shipmentEvent: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'ev-existing',
          tenantId: 't1',
          shipmentId: 's1',
        }),
      },
      shipment: {
        findFirst: jest.fn().mockResolvedValue({ id: 's1', status: ShipmentStatus.PICKED_UP }),
      },
    } as unknown as PrismaService;
    const gateway = { broadcastLifecycleUpdate: jest.fn() } as unknown as TrackingGateway;

    const service = new ShipmentLifecycleService(prisma, gateway);
    const res = await service.transitionStatus(adminUser, 's1', {
      targetStatus: ShipmentStatus.PICKED_UP,
      location: 'Parañaque Hub',
      idempotencyKey: 'idem-1',
    });

    expect(res.deduplicated).toBe(true);
    expect(gateway.broadcastLifecycleUpdate).not.toHaveBeenCalled();
  });

  it('logs and resolves shipment exceptions with audit history', async () => {
    const tx = {
      shipment: { findFirst: jest.fn().mockResolvedValue({ id: 's1', tenantId: 't1' }) },
      shipmentException: {
        create: jest.fn().mockResolvedValue({
          id: 'ex-1',
          exceptionType: ExceptionType.DAMAGED_SHIPMENT,
          status: ExceptionStatus.OPEN,
        }),
        findFirst: jest.fn().mockResolvedValue({
          id: 'ex-1',
          status: ExceptionStatus.OPEN,
        }),
        update: jest.fn().mockResolvedValue({
          id: 'ex-1',
          status: ExceptionStatus.RESOLVED,
          resolution: 'Repackaged at hub',
        }),
      },
      shipmentHistory: { create: jest.fn() },
    };
    const prisma = {
      withTenant: jest.fn(async (_tid: string, fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
    } as unknown as PrismaService;
    const gateway = { broadcastLifecycleUpdate: jest.fn() } as unknown as TrackingGateway;

    const service = new ShipmentLifecycleService(prisma, gateway);
    const created = await service.createException(adminUser, 's1', {
      exceptionType: ExceptionType.DAMAGED_SHIPMENT,
      reason: 'Outer carton crushed during linehaul',
    });
    expect(created.status).toBe(ExceptionStatus.OPEN);

    const resolved = await service.resolveException(adminUser, 's1', 'ex-1', 'Repackaged at hub');
    expect(resolved.status).toBe(ExceptionStatus.RESOLVED);
  });
});
