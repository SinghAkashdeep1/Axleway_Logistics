import { BadRequestException, HttpException } from '@nestjs/common';
import type { PrismaService } from '../../database/prisma.service';
import type { RedisService } from '../../redis/redis.service';
import { MarketingService } from './marketing.service';

describe('MarketingService', () => {
  const baseDto = {
    inquiryType: 'DEMO_REQUEST' as const,
    fullName: 'Maria Santos',
    email: 'maria@cebufreight.ph',
    companyName: 'Cebu Freight Solutions',
    message: 'Requesting a platform walkthrough for 30,000 monthly parcels.',
  };

  it('rejects submissions when the honeypot website field is populated', async () => {
    const prisma = {} as PrismaService;
    const redis = {} as RedisService;
    const service = new MarketingService(prisma, redis);

    await expect(
      service.createInquiry({ ...baseDto, website: 'https://spam-bot.example' }, '127.0.0.1'),
    ).rejects.toThrow(BadRequestException);
  });

  it('persists valid inquiries via Prisma and returns formatted referenceId + timestamp', async () => {
    const createdAt = new Date('2026-12-10T07:00:00.000Z');
    const prisma = {
      marketingInquiry: {
        create: jest.fn().mockImplementation(async ({ data }) => ({
          id: 'inq-123',
          referenceId: data.referenceId,
          inquiryType: 'DEMO_REQUEST',
          createdAt,
        })),
      },
    } as unknown as PrismaService;

    const redis = {
      getClient: () => ({
        status: 'ready',
        incr: jest.fn().mockResolvedValue(1),
        expire: jest.fn().mockResolvedValue(1),
      }),
    } as unknown as RedisService;

    const service = new MarketingService(prisma, redis);
    const result = await service.createInquiry(baseDto, '127.0.0.1', 'corr-1');

    expect(result.id).toBe('inq-123');
    expect(result.referenceId).toMatch(/^INQ-\d{4}-\d{6}$/);
    expect(result.inquiryType).toBe('DEMO_REQUEST');
    expect(result.submittedAt).toBe('2026-12-10T07:00:00.000Z');
  });

  it('looks up inquiry status using formatted INQ-YYYY-XXXXXX referenceId', async () => {
    const createdAt = new Date('2026-12-10T07:00:00.000Z');
    const findFirst = jest.fn().mockResolvedValue({
      id: 'inq-uuid-1',
      referenceId: 'INQ-2026-482913',
      inquiryType: 'DEMO_REQUEST',
      status: 'NEW',
      fullName: 'Maria Santos',
      companyName: 'Cebu Freight Solutions',
      createdAt,
    });
    const prisma = {
      marketingInquiry: { findFirst },
    } as unknown as PrismaService;

    const service = new MarketingService(prisma, {} as RedisService);
    const status = await service.getInquiryStatus('inq-2026-482913', 'maria@cebufreight.ph');

    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { referenceId: 'INQ-2026-482913', email: 'maria@cebufreight.ph' },
      }),
    );
    expect(status.referenceId).toBe('INQ-2026-482913');
  });

  it('enforces rate limiting when Redis counter exceeds limit', async () => {
    const prisma = {} as PrismaService;
    const redis = {
      getClient: () => ({
        status: 'ready',
        incr: jest.fn().mockResolvedValue(6),
        expire: jest.fn(),
      }),
    } as unknown as RedisService;

    const service = new MarketingService(prisma, redis);

    await expect(service.createInquiry(baseDto, '127.0.0.1')).rejects.toThrow(HttpException);
  });
});
