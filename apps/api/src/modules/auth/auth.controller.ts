import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { AuthUserProfile } from '@logistics/shared-types';
import { CurrentUser, Public } from '../../common/decorators/auth.decorators';
import { hasPaginationQuery, paginateArray } from '../../common/pagination/pagination.util';
import { AuthService, type AuthTokensBundle } from './auth.service';
import {
  ForgotPasswordDto,
  LoginDto,
  ResetPasswordDto,
  VerifyEmailDto,
  VerifyResetOtpDto,
} from './dto/auth.dto';

export const ACCESS_COOKIE = 'lf_access_token';
export const REFRESH_COOKIE = 'lf_refresh_token';
export const CSRF_COOKIE = 'lf_csrf_token';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
  ) {}

  @Public()
  @Post('login')
  @ApiOperation({ summary: 'Authenticate user and issue HTTP-only session cookies' })
  async login(
    @Body() dto: LoginDto,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<{ user: AuthUserProfile; csrfToken: string }> {
    const bundle = await this.authService.login(dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    this.setAuthCookies(reply, bundle);
    return { user: bundle.user, csrfToken: bundle.csrfToken };
  }

  @Public()
  @Post('refresh')
  @ApiOperation({ summary: 'Rotate refresh token and extend authenticated session' })
  async refresh(
    @Req() req: FastifyRequest & { cookies?: Record<string, string | undefined> },
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<{ user: AuthUserProfile; csrfToken: string }> {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE];
    if (!rawRefresh) {
      throw new UnauthorizedException({
        code: 'MISSING_REFRESH_TOKEN',
        message: 'Refresh token cookie is missing',
      });
    }

    const bundle = await this.authService.refreshSession(rawRefresh, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    this.setAuthCookies(reply, bundle);
    return { user: bundle.user, csrfToken: bundle.csrfToken };
  }

  @Post('logout')
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Revoke current session and clear cookies' })
  async logout(
    @CurrentUser() user: AuthUserProfile,
    @Req() req: FastifyRequest & { sessionId?: string },
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<{ loggedOut: true }> {
    if (req.sessionId) {
      await this.authService.logout(req.sessionId, user.tenantId, user.id);
    }
    this.clearAuthCookies(reply);
    return { loggedOut: true };
  }

  @Post('logout-all')
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Revoke all active sessions across all devices and clear cookies' })
  async logoutAll(
    @CurrentUser() user: AuthUserProfile,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<{ loggedOutAll: true; revokedCount: number }> {
    const result = await this.authService.logoutAll(user.tenantId, user.id);
    this.clearAuthCookies(reply);
    return { loggedOutAll: true, revokedCount: result.revokedCount };
  }

  @Get('me')
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Get current authenticated user profile, roles, and permissions' })
  async me(
    @CurrentUser() user: AuthUserProfile,
    @Req() req: FastifyRequest & { cookies?: Record<string, string | undefined> },
  ): Promise<{ user: AuthUserProfile; csrfToken?: string }> {
    const csrfToken = req.cookies?.[CSRF_COOKIE];
    return csrfToken ? { user, csrfToken } : { user };
  }

  @Public()
  @Post('forgot-password')
  @ApiOperation({ summary: 'Send password reset OTP to the email integrated with Employee ID' })
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.requestPasswordReset(dto.employeeId);
  }

  @Public()
  @Post('verify-reset-otp')
  @ApiOperation({ summary: 'Verify password reset OTP for an Employee ID' })
  async verifyResetOtp(@Body() dto: VerifyResetOtpDto) {
    return this.authService.verifyResetOtp(dto.employeeId, dto.otp);
  }

  @Public()
  @Post('reset-password')
  @ApiOperation({ summary: 'Reset password using valid OTP or invitation token' })
  async resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  @Public()
  @Post('verify-email')
  @ApiOperation({ summary: 'Verify user email address with verification token' })
  async verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.authService.verifyEmail(dto.token);
  }

  @Get('sessions')
  @ApiCookieAuth()
  @ApiOperation({ summary: 'List active sessions for current user' })
  async sessions(
    @CurrentUser() user: AuthUserProfile,
    @Req() req: FastifyRequest & { sessionId?: string },
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const items = await this.authService.listSessions(user.id, user.tenantId, req.sessionId);
    return hasPaginationQuery(page, limit) ? paginateArray(items, page, limit) : items;
  }

  @Delete('sessions/:sessionId')
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Revoke a specific active session' })
  async revokeSession(@Param('sessionId') sessionId: string, @CurrentUser() user: AuthUserProfile) {
    return this.authService.revokeSession(sessionId, user.id, user.tenantId);
  }

  @Get('login-activity')
  @ApiCookieAuth()
  @ApiOperation({ summary: 'List recent login activity for current user' })
  async loginActivity(
    @CurrentUser() user: AuthUserProfile,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const items = await this.authService.listLoginActivity(user.id, user.tenantId);
    return hasPaginationQuery(page, limit) ? paginateArray(items, page, limit) : items;
  }

  private setAuthCookies(reply: FastifyReply, bundle: AuthTokensBundle): void {
    const isProd = this.configService.get<string>('NODE_ENV') === 'production';
    const sameSite = isProd ? ('none' as const) : ('lax' as const);

    reply.setCookie(ACCESS_COOKIE, bundle.accessToken, {
      httpOnly: true,
      sameSite,
      secure: isProd,
      path: '/',
      maxAge: 15 * 60,
    });

    reply.setCookie(REFRESH_COOKIE, bundle.refreshToken, {
      httpOnly: true,
      sameSite,
      secure: isProd,
      path: '/api/v1/auth',
      maxAge: 7 * 24 * 60 * 60,
    });

    reply.setCookie(CSRF_COOKIE, bundle.csrfToken, {
      httpOnly: false,
      sameSite,
      secure: isProd,
      path: '/',
      maxAge: 7 * 24 * 60 * 60,
    });
  }

  private clearAuthCookies(reply: FastifyReply): void {
    const isProd = this.configService.get<string>('NODE_ENV') === 'production';
    const sameSite = isProd ? ('none' as const) : ('lax' as const);

    reply.clearCookie(ACCESS_COOKIE, {
      path: '/',
      sameSite,
      secure: isProd,
      httpOnly: true,
    });
    reply.clearCookie(REFRESH_COOKIE, {
      path: '/api/v1/auth',
      sameSite,
      secure: isProd,
      httpOnly: true,
    });
    reply.clearCookie(CSRF_COOKIE, { path: '/', sameSite, secure: isProd, httpOnly: false });
  }
}
