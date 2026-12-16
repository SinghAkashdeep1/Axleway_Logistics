import { BadRequestException } from '@nestjs/common';
import { ShipmentStatus } from '@prisma/client';
import type { PrismaService } from '../../database/prisma.service';
import { SequenceService } from '../../database/sequence.service';
import type { RedisService } from '../../redis/redis.service';
import { BulkImportsService } from './bulk-imports.service';
import { ShipmentsService } from './shipments.service';

describe('Phase 4 — Bookings, Shipments, PDF & Bulk Imports', () => {
  it('SequenceService formats unique booking refs, shipment refs, and tracking numbers', () => {
    const seq = new SequenceService();
    const year = new Date().getFullYear();
    expect(seq.formatBookingRef(42)).toBe(`BK-${year}-000042`);
    expect(seq.formatShipmentRef(7)).toBe(`SHP-${year}-000007`);
    expect(seq.formatTrackingNumber('mex-us', 123)).toBe(`MEX-US-${year}-000123`);
  });

  it('ShipmentsService rejects COD shipment without positive COD amount', async () => {
    const prisma = {} as PrismaService;
    const service = new ShipmentsService(prisma, new SequenceService());

    await expect(
      service.createShipment('t1', 'u1', {
        shipmentType: 'PARCEL',
        selectedService: 'STANDARD',
        paymentType: 'COD',
        codAmountUsd: 0,
        senderName: 'John',
        senderPhone: '+1 (212) 555-0101',
        pickupAddress: '123 Broadway',
        originCity: 'New York',
        originState: 'New York',
        originPostalCode: '10001',
        receiverName: 'Sarah',
        receiverPhone: '+1 (312) 555-0102',
        destinationAddress: '456 Michigan Ave',
        destinationCity: 'Chicago',
        destinationState: 'Illinois',
        destinationPostalCode: '60601',
        parcelDescription: 'Parcel',
        weightLbs: 3.5,
        packageQuantity: 1,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('ShipmentsService prevents cancelling a DELIVERED shipment', async () => {
    const tx = {
      shipment: {
        findFirst: jest.fn().mockResolvedValue({ id: 's1', status: ShipmentStatus.DELIVERED }),
      },
    };
    const prisma = {
      withTenant: jest.fn(async (_tid: string, fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
    } as unknown as PrismaService;

    const service = new ShipmentsService(prisma, new SequenceService());
    await expect(service.cancelShipment('t1', 'u1', 's1', 'Changed mind')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('ShipmentsService exports CSV with escaped fields', async () => {
    const tx = {
      shipment: {
        findMany: jest.fn().mockResolvedValue([
          {
            shipmentRef: 'SHP-2026-000001',
            trackingNumber: 'MEX-US-2026-000001',
            status: 'PENDING_PICKUP',
            selectedService: 'EXPRESS',
            paymentType: 'COD',
            codAmountUsd: 150,
            originCity: 'New York',
            destinationCity: 'Chicago',
            senderName: 'John "Jr."',
            receiverName: 'Sarah',
            weightLbs: 5.5,
            createdAt: new Date('2026-12-10T00:00:00.000Z'),
          },
        ]),
      },
    };
    const prisma = {
      withTenant: jest.fn(async (_tid: string, fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
    } as unknown as PrismaService;

    const service = new ShipmentsService(prisma, new SequenceService());
    const csv = await service.exportShipmentsCsv('t1', {});

    expect(csv).toContain('ShipmentRef,TrackingNumber');
    expect(csv).toContain('"MEX-US-2026-000001"');
    expect(csv).toContain('"John ""Jr."""');
  });

  it('BulkImportsService parses CSV spreadsheets and suggests column mappings', async () => {
    const prisma = {} as PrismaService;
    const redis = {
      getClient: () => ({ duplicate: () => ({ on: jest.fn(), quit: jest.fn() }) }),
    } as unknown as RedisService;

    const service = new BulkImportsService(prisma, redis);
    const csvBuffer = Buffer.from(
      'senderName,receiverName,originCity,destinationCity,weightLbs\nJohn,Sarah,New York,Chicago,5.5',
    );
    const preview = await service.previewFile(csvBuffer, 'shipments.csv');

    expect(preview.totalRows).toBe(1);
    expect(preview.suggestedMapping.senderName).toBe('senderName');
    expect(preview.suggestedMapping.destinationCity).toBe('destinationCity');
  });
});
