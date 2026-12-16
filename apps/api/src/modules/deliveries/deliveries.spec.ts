import { ConflictException } from '@nestjs/common';
import { AssignmentStatus, PickupStatus, ShipmentStatus } from '@prisma/client';
import type { PrismaService } from '../../database/prisma.service';
import { SequenceService } from '../../database/sequence.service';
import { PickupsService } from '../pickups/pickups.service';
import { DeliveriesService } from './deliveries.service';

describe('Phase 6 — Pickups, Deliveries, POD & RTO', () => {
  it('PickupsService deduplicates repeated confirmPickup calls via idempotencyKey', async () => {
    const prisma = {
      pickupRequest: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'pu-1',
          tenantId: 't1',
          status: PickupStatus.CONFIRMED,
        }),
      },
    } as unknown as PrismaService;

    const service = new PickupsService(prisma, new SequenceService());
    const res = await service.confirmPickup('t1', 'u1', 'pu-1', 'Done', 'idem-pu-1');

    expect(res.deduplicated).toBe(true);
    expect(res.pickup.status).toBe(PickupStatus.CONFIRMED);
  });

  it('DeliveriesService blocks duplicate active assignments for the same shipment', async () => {
    const tx = {
      deliveryAgent: { findFirst: jest.fn().mockResolvedValue({ id: 'ag-1', fullName: 'Carlo' }) },
      shipment: { findMany: jest.fn().mockResolvedValue([{ id: 's1' }]) },
      deliveryAssignment: { findMany: jest.fn().mockResolvedValue([{ id: 'asg-existing' }]) },
    };
    const prisma = {
      withTenant: jest.fn(async (_tid: string, fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
    } as unknown as PrismaService;

    const service = new DeliveriesService(prisma);
    await expect(
      service.assignShipments('t1', 'u1', { shipmentIds: ['s1'], agentId: 'ag-1' }),
    ).rejects.toThrow(ConflictException);
  });

  it('DeliveriesService reassigns delivery by deactivating previous assignment', async () => {
    const assignmentUpdate = jest.fn();
    const assignmentCreate = jest.fn().mockResolvedValue({ id: 'asg-new', agentId: 'ag-2' });

    const tx = {
      shipment: {
        findFirst: jest.fn().mockResolvedValue({ id: 's1', tenantId: 't1' }),
        update: jest.fn(),
      },
      deliveryAgent: {
        findFirst: jest.fn().mockResolvedValue({ id: 'ag-2', fullName: 'Marco Bautista' }),
      },
      deliveryAssignment: {
        findFirst: jest.fn().mockResolvedValue({ id: 'asg-old', batchCode: 'B1' }),
        update: assignmentUpdate,
        create: assignmentCreate,
      },
      shipmentHistory: { create: jest.fn() },
    };
    const prisma = {
      withTenant: jest.fn(async (_tid: string, fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
    } as unknown as PrismaService;

    const service = new DeliveriesService(prisma);
    const res = await service.reassignDelivery('t1', 'u1', 's1', 'ag-2', 'Load balancing');

    expect(res.id).toBe('asg-new');
    expect(assignmentUpdate).toHaveBeenCalledWith({
      where: { id: 'asg-old' },
      data: { status: AssignmentStatus.REASSIGNED, isActive: false },
    });
  });

  it('DeliveriesService captures POD, completes assignment, and marks shipment DELIVERED', async () => {
    const assignmentUpdate = jest.fn();
    const shipmentUpdate = jest.fn();
    const podCreate = jest.fn().mockResolvedValue({ id: 'pod-1', recipientName: 'Maria Santos' });

    const tx = {
      shipment: {
        findFirst: jest.fn().mockResolvedValue({
          id: 's1',
          tenantId: 't1',
          status: ShipmentStatus.OUT_FOR_DELIVERY,
          destinationCity: 'Makati',
        }),
        update: shipmentUpdate,
      },
      proofOfDelivery: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: podCreate,
      },
      deliveryAssignment: {
        findFirst: jest.fn().mockResolvedValue({ id: 'asg-1', agentId: 'ag-1' }),
        update: assignmentUpdate,
      },
      shipmentEvent: { create: jest.fn() },
    };
    const prisma = {
      proofOfDelivery: { findUnique: jest.fn().mockResolvedValue(null) },
      withTenant: jest.fn(async (_tid: string, fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
    } as unknown as PrismaService;

    const service = new DeliveriesService(prisma);
    const res = await service.capturePod('t1', 'u1', 's1', {
      recipientName: 'Maria Santos',
      idempotencyKey: 'pod-idem-1',
    });

    expect(res.deduplicated).toBe(false);
    expect(podCreate).toHaveBeenCalled();
    expect(assignmentUpdate).toHaveBeenCalledWith({
      where: { id: 'asg-1' },
      data: expect.objectContaining({ status: AssignmentStatus.COMPLETED, isActive: false }),
    });
    expect(shipmentUpdate).toHaveBeenCalledWith({
      where: { id: 's1' },
      data: { status: ShipmentStatus.DELIVERED },
    });
  });

  it('DeliveriesService records failed attempt and advances RTO', async () => {
    const tx = {
      shipment: {
        findFirst: jest.fn().mockResolvedValue({
          id: 's1',
          tenantId: 't1',
          status: ShipmentStatus.OUT_FOR_DELIVERY,
          destinationCity: 'Chicago',
        }),
        update: jest.fn().mockResolvedValue({ id: 's1', status: ShipmentStatus.RETURN_INITIATED }),
      },
      deliveryAssignment: {
        findFirst: jest.fn().mockResolvedValue({ id: 'asg-1', agentId: 'ag-1' }),
        update: jest.fn(),
      },
      deliveryAttempt: {
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn().mockResolvedValue({ id: 'att-1', outcome: 'FAILED' }),
      },
      shipmentEvent: { create: jest.fn() },
      shipmentException: { create: jest.fn() },
    };
    const prisma = {
      deliveryAttempt: { findUnique: jest.fn().mockResolvedValue(null) },
      withTenant: jest.fn(async (_tid: string, fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
    } as unknown as PrismaService;

    const service = new DeliveriesService(prisma);
    const attempt = await service.recordAttempt('t1', 'u1', 's1', {
      outcome: 'FAILED',
      failureReason: 'Consignee unreachable',
      nextAction: 'RETURN_TO_ORIGIN',
    });
    expect(attempt.attempt.outcome).toBe('FAILED');

    const rto = await service.advanceRto(
      't1',
      'u1',
      's1',
      'RETURN_INITIATED',
      'Chicago',
      'Max attempts',
    );
    expect(rto.status).toBe(ShipmentStatus.RETURN_INITIATED);
  });
});
