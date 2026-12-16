import { Test } from '@nestjs/testing';
import { of, lastValueFrom } from 'rxjs';
import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';
import { CorrelationAndResponseInterceptor } from '../../common/interceptors/response.interceptor';

describe('HealthController & Response Envelope (Integration)', () => {
  let controller: HealthController;
  let interceptor: CorrelationAndResponseInterceptor<unknown>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        {
          provide: HealthService,
          useValue: {
            getHealth: jest.fn().mockResolvedValue({
              status: 'ok',
              service: '@logistics/api',
              version: '0.1.0',
              timestamp: '2026-12-10T00:00:00.000Z',
              uptimeSeconds: 10,
              checks: { database: 'up', redis: 'up' },
            }),
          },
        },
      ],
    }).compile();

    controller = moduleRef.get(HealthController);
    interceptor = new CorrelationAndResponseInterceptor();
  });

  it('wraps HealthController response in ApiResponse envelope with correlationId', async () => {
    const headersSet: Record<string, string> = {};
    const mockContext = {
      switchToHttp: () => ({
        getRequest: () => ({ headers: { 'x-correlation-id': 'test-corr-id' } }),
        getResponse: () => ({
          header: (k: string, v: string) => {
            headersSet[k] = v;
          },
        }),
      }),
    } as unknown as ExecutionContext;

    const healthData = await controller.check();
    const next: CallHandler = { handle: () => of(healthData) };

    const result = (await lastValueFrom(interceptor.intercept(mockContext, next))) as {
      success: boolean;
      correlationId: string;
      data: { status: string };
    };

    expect(headersSet['x-correlation-id']).toBe('test-corr-id');
    expect(result.success).toBe(true);
    expect(result.correlationId).toBe('test-corr-id');
    expect(result.data.status).toBe('ok');
  });
});
