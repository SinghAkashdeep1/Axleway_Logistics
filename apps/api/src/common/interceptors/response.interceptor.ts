import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { map, type Observable } from 'rxjs';
import { APP_CONSTANTS } from '@logistics/config';
import type { ApiResponse } from '@logistics/shared-types';

@Injectable()
export class CorrelationAndResponseInterceptor<T> implements NestInterceptor<T, ApiResponse<T>> {
  intercept(context: ExecutionContext, next: CallHandler<T>): Observable<ApiResponse<T>> {
    const http = context.switchToHttp();
    const request = http.getRequest<FastifyRequest & { correlationId?: string }>();
    const reply = http.getResponse<FastifyReply>();

    const incomingId = request.headers[APP_CONSTANTS.CORRELATION_ID_HEADER];
    const correlationId =
      typeof incomingId === 'string' && incomingId.trim().length > 0
        ? incomingId.trim()
        : randomUUID();

    request.correlationId = correlationId;
    void reply.header(APP_CONSTANTS.CORRELATION_ID_HEADER, correlationId);

    return next.handle().pipe(
      map((data) => ({
        success: true as const,
        data,
        correlationId,
        timestamp: new Date().toISOString(),
      })),
    );
  }
}
