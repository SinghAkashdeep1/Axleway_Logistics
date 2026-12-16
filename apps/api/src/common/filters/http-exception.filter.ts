import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { ApiErrorResponse } from '@logistics/shared-types';
import { APP_CONSTANTS } from '@logistics/config';

@Catch()
export class GlobalHttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const reply = ctx.getResponse<FastifyReply>();
    const request = ctx.getRequest<FastifyRequest & { correlationId?: string }>();

    const status =
      exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;

    const correlationId =
      request.correlationId ??
      (request.headers[APP_CONSTANTS.CORRELATION_ID_HEADER] as string | undefined) ??
      'unknown';

    let code = 'INTERNAL_SERVER_ERROR';
    let message = 'An unexpected error occurred';
    let details: unknown;

    if (exception instanceof HttpException) {
      const response = exception.getResponse();
      if (typeof response === 'string') {
        message = response;
        code = HttpStatus[status] ?? 'HTTP_ERROR';
      } else if (typeof response === 'object' && response !== null) {
        const obj = response as Record<string, unknown>;
        code = (obj.code as string) ?? HttpStatus[status] ?? 'HTTP_ERROR';
        if (Array.isArray(obj.message)) {
          const messages = obj.message.map((m) => String(m));
          message = messages[0] ?? 'Please review the validation errors below.';
          details = messages;
          code = 'VALIDATION_ERROR';
        } else {
          message = (obj.message as string) ?? exception.message;
          details = obj.details;
        }
      }
    } else if (exception instanceof Error) {
      message = exception.message;
    }

    const body: ApiErrorResponse = {
      success: false,
      error: {
        code,
        message,
        ...(details !== undefined ? { details } : {}),
      },
      correlationId,
      timestamp: new Date().toISOString(),
      path: request.url,
    };

    void reply.status(status).send(body);
  }
}
