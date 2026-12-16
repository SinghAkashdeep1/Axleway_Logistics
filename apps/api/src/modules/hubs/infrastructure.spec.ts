import { BadRequestException } from '@nestjs/common';
import { ShipmentStatus, VehicleAvailability } from '@prisma/client';
import type { AuthUserProfile } from '@logistics/shared-types';
import type { PrismaService } from '../../database/prisma.service';
import { FleetService } from '../fleet/fleet.service';
import { ZonesService } from '../zones/zones.service';
import { HubsService } from './hubs.service';

describe('Phase 7 — Hubs, Zones, Serviceability, Routes & Fleet', () => {
  it('HubsService filters hubs by user assigned HUB locations', async () => {
    const findMany = jest.fn().mockResolvedValue([{ id: 'hub-1', code: 'HUB-MNL-SOUTH' }]);
    const prisma = {
      withTenant: jest.fn(
        async (_tid: string, fn: (t: { hub: { findMany: typeof findMany } }) => Promise<unknown>) =>
          fn({ hub: { findMany } }),
      ),
    } as unknown as PrismaService;

    const restrictedUser = {
      id: 'u1',
      tenantId: 't1',
      locations: [{ id: 'l1', locationType: 'HUB', locationId: 'hub-1', locationName: 'Manila' }],
    } as unknown as AuthUserProfile;

    const service = new HubsService(prisma);
    await service.listHubs(restrictedUser);

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { tenantId: 't1', id: { in: ['hub-1'] } },
      }),
    );
  });

  it('HubsService executes hub-to-hub transfer and updates shipment hub & status', async () => {
    const shipmentUpdate = jest.fn();
    const transferCreate = jest.fn().mockResolvedValue({ id: 'tr-1', actionType: 'TRANSFER' });

    const tx = {
      hub: {
        findFirst: jest
          .fn()
          .mockResolvedValueOnce({ id: 'hub-1', code: 'HUB-MNL', name: 'Manila Hub' })
          .mockResolvedValueOnce({ id: 'hub-2', code: 'HUB-CEB', name: 'Cebu Hub' }),
      },
      shipment: {
        findFirst: jest
          .fn()
          .mockResolvedValue({ id: 's1', status: ShipmentStatus.RECEIVED_AT_HUB }),
        update: shipmentUpdate,
      },
      hubTransfer: { create: transferCreate },
      shipmentEvent: { create: jest.fn() },
    };

    const prisma = {
      withTenant: jest.fn(async (_tid: string, fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
    } as unknown as PrismaService;

    const service = new HubsService(prisma);
    const res = await service.executeHubOperation('t1', 'u1', 'hub-1', {
      shipmentId: 's1',
      actionType: 'TRANSFER',
      toHubId: 'hub-2',
    });

    expect(res.actionType).toBe('TRANSFER');
    expect(shipmentUpdate).toHaveBeenCalledWith({
      where: { id: 's1' },
      data: { status: ShipmentStatus.IN_TRANSIT, hubId: 'hub-2' },
    });
  });

  it('ZonesService checks serviceability by postal code and supported service', async () => {
    const tx = {
      deliveryZone: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'z1',
            code: 'ZONE-NCR-SOUTH',
            name: 'Parañaque',
            supportedServices: ['STANDARD', 'EXPRESS'],
          },
        ]),
      },
    };
    const prisma = {
      withTenant: jest.fn(async (_tid: string, fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
    } as unknown as PrismaService;

    const service = new ZonesService(prisma);
    const ok = await service.checkServiceability('t1', '1704', 'EXPRESS');
    expect(ok.serviceable).toBe(true);

    const notSupported = await service.checkServiceability('t1', '1704', 'FREIGHT');
    expect(notSupported.serviceable).toBe(false);
  });

  it('ZonesService rejects hub routes with identical origin and destination hubs', async () => {
    const service = new ZonesService({} as PrismaService);
    await expect(
      service.createRoute('t1', {
        code: 'R1',
        name: 'Invalid',
        originHubId: 'hub-1',
        destinationHubId: 'hub-1',
        transitHours: 12,
        transportMode: 'LINEHAUL_TRUCK',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('FleetService dispatches trip and marks vehicle ASSIGNED', async () => {
    const vehicleUpdate = jest.fn();
    const tx = {
      fleetVehicle: {
        findFirst: jest.fn().mockResolvedValue({ id: 'v1', assignedRouteId: 'r1' }),
        update: vehicleUpdate,
      },
      fleetTrip: {
        create: jest.fn().mockResolvedValue({ id: 'trip-1', status: 'IN_PROGRESS' }),
      },
    };
    const prisma = {
      withTenant: jest.fn(async (_tid: string, fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
    } as unknown as PrismaService;

    const service = new FleetService(prisma);
    const trip = await service.createTrip('t1', { vehicleId: 'v1', driverName: 'Roberto Dizon' });

    expect(trip.status).toBe('IN_PROGRESS');
    expect(vehicleUpdate).toHaveBeenCalledWith({
      where: { id: 'v1' },
      data: { availability: VehicleAvailability.ASSIGNED, assignedDriverName: 'Roberto Dizon' },
    });
  });
});
