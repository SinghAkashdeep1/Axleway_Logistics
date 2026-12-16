import { HttpException, NotFoundException } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import type { PrismaService } from '../../database/prisma.service';
import type { RedisService } from '../../redis/redis.service';
import { PublicTrackingController } from './public-tracking.controller';

describe('PublicTrackingController', () => {
  const mockRedis = {
    getClient: () => ({
      status: 'ready',
      incr: jest.fn().mockResolvedValue(1),
      expire: jest.fn().mockResolvedValue(1),
    }),
  } as unknown as RedisService;

  it('throws uniform NotFoundException when no shipment record exists', async () => {
    const prisma = {
      shipment: { findFirst: jest.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;
    const controller = new PublicTrackingController(prisma, mockRedis);
    await expect(
      controller.lookup('LKF-PH-2026-0001', { ip: '127.0.0.1' } as FastifyRequest),
    ).rejects.toThrow(NotFoundException);
  });

  it('rejects short enumeration probes without querying database', async () => {
    const findFirst = jest.fn();
    const prisma = { shipment: { findFirst } } as unknown as PrismaService;
    const controller = new PublicTrackingController(prisma, mockRedis);
    await expect(controller.lookup('ABC', { ip: '127.0.0.1' } as FastifyRequest)).rejects.toThrow(
      NotFoundException,
    );
    expect(findFirst).not.toHaveBeenCalled();
  });

  it('enforces rate limiting on public tracking lookups', async () => {
    const limitedRedis = {
      getClient: () => ({
        status: 'ready',
        incr: jest.fn().mockResolvedValue(31),
        expire: jest.fn(),
      }),
    } as unknown as RedisService;
    const prisma = {} as PrismaService;
    const controller = new PublicTrackingController(prisma, limitedRedis);

    await expect(
      controller.lookup('LKF-PH-2026-0001', { ip: '127.0.0.1' } as FastifyRequest),
    ).rejects.toThrow(HttpException);
  });
});
