import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../decorators/auth.decorators';
import { CSRF_COOKIE } from '../../modules/auth/auth.controller';
import type { AuthenticatedRequest } from './auth.guard';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (SAFE_METHODS.has(request.method.toUpperCase())) {
      return true;
    }

    // Only enforce double-submit CSRF when authenticating via cookies
    if (!request.authViaCookie) {
      return true;
    }

    const cookieCsrf = request.cookies?.[CSRF_COOKIE];
    const headerCsrf = request.headers['x-csrf-token'];

    if (!cookieCsrf || typeof headerCsrf !== 'string' || cookieCsrf !== headerCsrf) {
      throw new ForbiddenException({
        code: 'CSRF_TOKEN_INVALID',
        message: 'Invalid or missing CSRF token',
      });
    }

    return true;
  }
}
