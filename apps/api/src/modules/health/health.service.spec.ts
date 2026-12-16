import { HealthService } from './health.service';
import type { PrismaService } from '../../database/prisma.service';
import type { RedisService } from '../../redis/redis.service';

describe('HealthService', () => {
  it('returns status ok when both database and redis are healthy', async () => {
    const prisma = { isHealthy: jest.fn().mockResolvedValue(true) } as unknown as PrismaService;
    const redis = { isHealthy: jest.fn().mockResolvedValue(true) } as unknown as RedisService;

    const service = new HealthService(prisma, redis);
    const result = await service.getHealth();

    expect(result.status).toBe('ok');
    expect(result.checks).toEqual({ database: 'up', redis: 'up' });
  });

  it('returns status degraded when one dependency is down', async () => {
    const prisma = { isHealthy: jest.fn().mockResolvedValue(true) } as unknown as PrismaService;
    const redis = { isHealthy: jest.fn().mockResolvedValue(false) } as unknown as RedisService;

    const service = new HealthService(prisma, redis);
    const result = await service.getHealth();

    expect(result.status).toBe('degraded');
    expect(result.checks).toEqual({ database: 'up', redis: 'down' });
  });
});
