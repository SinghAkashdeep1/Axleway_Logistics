import {
  Controller,
  Get,
  HttpException,
  HttpStatus,
  NotFoundException,
  Param,
  Req,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import type { PublicTrackingResult } from '@logistics/shared-types';
import { Public } from '../../common/decorators/auth.decorators';
import { PrismaService } from '../../database/prisma.service';
import { RedisService } from '../../redis/redis.service';

const TRACKING_RATE_LIMIT_MAX = 30;
const TRACKING_RATE_LIMIT_WINDOW_SEC = 60;

@ApiTags('Public Tracking')
@Controller('public/tracking')
export class PublicTrackingController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) { }

  @Public()
  @Get(':trackingNumber')
  @ApiOperation({ summary: 'Secure, rate-limited public shipment tracking lookup' })
  @ApiParam({ name: 'trackingNumber', example: 'MEX-PH-2026-1001' })
  async lookup(
    @Param('trackingNumber') trackingNumber: string,
    @Req() req: FastifyRequest,
  ): Promise<PublicTrackingResult> {
    await this.enforceRateLimit(req.ip);

    const normalized = trackingNumber.trim().toUpperCase();
    // Prevent enumeration with short/trivial probes
    if (normalized.length < 8 || !/^[A-Z0-9-]+$/.test(normalized)) {
      throw new NotFoundException({
        code: 'SHIPMENT_NOT_FOUND',
        message: 'No shipment record found for the provided tracking number.',
      });
    }

    const shipment = await this.prisma.shipment.findFirst({
      where: { trackingNumber: normalized },
      select: {
        trackingNumber: true,
        status: true,
        originCity: true,
        originState: true,
        destinationCity: true,
        destinationState: true,
        estimatedDeliveryAt: true,
        events: {
          orderBy: { occurredAt: 'asc' },
          select: {
            id: true,
            status: true,
            location: true,
            description: true,
            occurredAt: true,
          },
        },
      },
    });

    if (!shipment) {
      throw new NotFoundException({
        code: 'SHIPMENT_NOT_FOUND',
        message: 'No shipment record found for the provided tracking number.',
      });
    }

    // Customer-safe payload only (no sender/receiver PII, phone numbers, street addresses, or internal IDs)
    return {
      trackingNumber: shipment.trackingNumber,
      status: shipment.status,
      origin: `${shipment.originCity}, ${shipment.originState}`,
      destination: `${shipment.destinationCity}, ${shipment.destinationState}`,
      estimatedDelivery: shipment.estimatedDeliveryAt?.toISOString() ?? null,
      timeline: shipment.events.map((e) => ({
        id: e.id,
        status: e.status,
        location: e.location,
        description: e.description,
        occurredAt: e.occurredAt.toISOString(),
      })),
    };
  }

  private async enforceRateLimit(ip?: string): Promise<void> {
    if (!ip) return;
    try {
      const client = this.redis.getClient();
      if (client.status === 'wait') {
        await client.connect();
      }
      const key = `ratelimit:public:tracking:${ip}`;
      const count = await client.incr(key);
      if (count === 1) {
        await client.expire(key, TRACKING_RATE_LIMIT_WINDOW_SEC);
      }
      if (count > TRACKING_RATE_LIMIT_MAX) {
        throw new HttpException(
          {
            code: 'RATE_LIMITED',
            message: 'Too many tracking requests. Please wait a minute and try again.',
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    } catch (err) {
      if (err instanceof HttpException) throw err;
    }
  }
}
