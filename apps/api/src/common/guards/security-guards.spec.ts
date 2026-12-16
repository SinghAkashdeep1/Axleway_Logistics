import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from './auth.guard';
import { CsrfGuard } from './csrf.guard';
import { LocationGuard } from './location.guard';
import type { AuthService } from '../../modules/auth/auth.service';

describe('Security Guards (Auth, CSRF, Location)', () => {
  it('AuthGuard rejects unauthenticated requests to protected endpoints', async () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(false),
    } as unknown as Reflector;
    const authService = {} as AuthService;
    const config = { getOrThrow: () => 'secret' } as unknown as ConfigService;
    const guard = new AuthGuard(reflector, authService, config);

    const ctx = {
      getHandler: jest.fn(),
      getClass: jest.fn(),
      switchToHttp: () => ({
        getRequest: () => ({ headers: {}, cookies: {} }),
      }),
    } as unknown as ExecutionContext;

    await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
  });

  it('CsrfGuard blocks mutating cookie-authenticated requests without matching x-csrf-token', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(false),
    } as unknown as Reflector;
    const guard = new CsrfGuard(reflector);

    const ctx = {
      getHandler: jest.fn(),
      getClass: jest.fn(),
      switchToHttp: () => ({
        getRequest: () => ({
          method: 'POST',
          authViaCookie: true,
          cookies: { lf_csrf_token: 'expected-token' },
          headers: { 'x-csrf-token': 'wrong-token' },
        }),
      }),
    } as unknown as ExecutionContext;

    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('LocationGuard blocks access to unauthorized hubs when user has location restrictions', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue({ locationType: 'HUB', paramName: 'id' }),
    } as unknown as Reflector;
    const guard = new LocationGuard(reflector);

    const ctx = {
      getHandler: jest.fn(),
      getClass: jest.fn(),
      switchToHttp: () => ({
        getRequest: () => ({
          params: { id: 'hub-cebu-02' },
          user: {
            locations: [
              { id: '1', locationType: 'HUB', locationId: 'hub-mnl-01', locationName: 'Manila' },
            ],
          },
        }),
      }),
    } as unknown as ExecutionContext;

    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });
});
