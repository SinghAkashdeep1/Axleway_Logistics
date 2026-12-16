import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { SubscriptionStatus } from '@prisma/client';
import type { FastifyRequest } from 'fastify';
import type { AuthUserProfile } from '@logistics/shared-types';
import { PrismaService } from '../../database/prisma.service';
import { IS_PUBLIC_KEY } from '../decorators/auth.decorators';

const ALLOWED_UNPAID_PREFIXES = [
  '/auth',
  '/health',
  '/billing',
  '/subscriptions',
  '/public',
  '/notifications',
];

@Injectable()
export class SubscriptionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<
      FastifyRequest & { user?: AuthUserProfile }
    >();
    const user = request.user;
    if (!user || user.isPlatformAdmin) {
      return true;
    }

    const rawPath = (request.url || '').split('?')[0] ?? '';
    const routePath = rawPath.replace(/^\/api\/v\d+/, '');
    if (ALLOWED_UNPAID_PREFIXES.some((prefix) => routePath.startsWith(prefix))) {
      return true;
    }

    const subscription = await this.prisma.tenantSubscription.findUnique({
      where: { tenantId: user.tenantId },
      select: { status: true },
    });

    if (!subscription || subscription.status !== SubscriptionStatus.ACTIVE) {
      throw new ForbiddenException({
        code: 'SUBSCRIPTION_PAYMENT_REQUIRED',
        message:
          'Active subscription payment is required before accessing operational features. Please complete payment in Billing & Finance -> Subscription Plan.',
      });
    }

    return true;
  }
}

