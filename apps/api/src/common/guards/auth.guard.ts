import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import * as jwt from 'jsonwebtoken';
import type { AuthUserProfile } from '@logistics/shared-types';
import { IS_PUBLIC_KEY } from '../decorators/auth.decorators';
import { type AccessTokenPayload, AuthService } from '../../modules/auth/auth.service';
import { ACCESS_COOKIE } from '../../modules/auth/auth.controller';

export interface AuthenticatedRequest {
  method: string;
  headers: Record<string, string | string[] | undefined>;
  cookies?: Record<string, string | undefined>;
  params?: Record<string, string | undefined>;
  query?: Record<string, string | undefined>;
  correlationId?: string;
  sessionId?: string;
  authViaCookie?: boolean;
  user?: AuthUserProfile;
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const cookieToken = request.cookies?.[ACCESS_COOKIE];
    const authHeader = request.headers.authorization;
    const bearerToken =
      typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : undefined;

    const token = cookieToken ?? bearerToken;
    if (!token) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Authentication token is required',
      });
    }

    let decoded: AccessTokenPayload;
    try {
      decoded = jwt.verify(
        token,
        this.configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
      ) as AccessTokenPayload;
    } catch {
      throw new UnauthorizedException({
        code: 'TOKEN_EXPIRED_OR_INVALID',
        message: 'Access token is invalid or expired',
      });
    }

    const user = await this.authService.validateAccessSession(decoded);
    request.user = user;
    request.sessionId = decoded.sid;
    request.authViaCookie = Boolean(cookieToken);

    return true;
  }
}
