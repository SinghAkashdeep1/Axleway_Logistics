import { Injectable } from '@nestjs/common';
import type { HealthStatus } from '@logistics/shared-types';
import { PrismaService } from '../../database/prisma.service';
import { RedisService } from '../../redis/redis.service';

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async getHealth(): Promise<HealthStatus> {
    const [dbUp, redisUp] = await Promise.all([this.prisma.isHealthy(), this.redis.isHealthy()]);

    const status: HealthStatus['status'] =
      dbUp && redisUp ? 'ok' : dbUp || redisUp ? 'degraded' : 'down';

    return {
      status,
      service: '@logistics/api',
      version: '0.1.0',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      checks: {
        database: dbUp ? 'up' : 'down',
        redis: redisUp ? 'up' : 'down',
      },
    };
  }
}
