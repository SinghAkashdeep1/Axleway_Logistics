import { BadRequestException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TenantStatus, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import * as jwt from 'jsonwebtoken';
import type { PrismaService } from '../../database/prisma.service';
import { AuthService, sha256 } from './auth.service';
import { UsersService } from '../users/users.service';
import { RolesService } from '../roles/roles.service';

describe('Phase 2 Security & Tenant Isolation', () => {
  const config = {
    getOrThrow: (key: string) =>
      key === 'JWT_ACCESS_SECRET' ? 'test_access_secret_12345' : 'test_refresh_secret_12345',
    get: () => 'test',
  } as unknown as ConfigService;

  it('rejects login for suspended user accounts', async () => {
    const hash = await bcrypt.hash('Password123!', 4);
    const prisma = {
      user: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'u1',
          tenantId: 't1',
          employeeId: 'MET-0001',
          email: 'suspended@metroexpress.ph',
          passwordHash: hash,
          status: UserStatus.SUSPENDED,
          tenant: { status: TenantStatus.ACTIVE },
          roleAssignments: [],
          locationAssignments: [],
        }),
      },
      loginActivity: { create: jest.fn() },
    } as unknown as PrismaService;

    const service = new AuthService(prisma, config);
    await expect(
      service.login({ employeeId: 'met-0001', password: 'Password123!' }, {}),
    ).rejects.toThrow(ForbiddenException);
  });

  it('authenticates directly by globally unique employeeId without tenantSlug', async () => {
    const hash = await bcrypt.hash('Password123!', 4);
    const findFirst = jest.fn().mockResolvedValue({
      id: 'u2',
      tenantId: 't2',
      employeeId: 'PAC-0001',
      email: 'shared@company.us',
      passwordHash: hash,
      status: UserStatus.SUSPENDED,
      tenant: { status: TenantStatus.ACTIVE },
      roleAssignments: [],
      locationAssignments: [],
    });
    const prisma = {
      user: { findFirst },
      loginActivity: { create: jest.fn() },
    } as unknown as PrismaService;

    const service = new AuthService(prisma, config);
    await expect(
      service.login({ employeeId: 'pac-0001', password: 'Password123!' }, {}),
    ).rejects.toThrow(ForbiddenException);
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          employeeId: 'PAC-0001',
          deletedAt: null,
        },
      }),
    );
  });

  it('issues, verifies, and consumes a 6-digit OTP for password reset by employeeId', async () => {
    const updateManyTokens = jest.fn().mockResolvedValue({ count: 0 });
    const createToken = jest.fn().mockResolvedValue({ id: 'tok-1' });
    const updateToken = jest.fn().mockResolvedValue({ id: 'tok-1' });
    const updateUser = jest.fn().mockResolvedValue({ id: 'u1' });
    const updateManySessions = jest.fn().mockResolvedValue({ count: 1 });

    let savedHash = '';
    createToken.mockImplementation(({ data }: { data: { tokenHash: string } }) => {
      savedHash = data.tokenHash;
      return Promise.resolve({ id: 'tok-1' });
    });

    const devConfig = {
      ...config,
      get: (key: string) => (key === 'NODE_ENV' ? 'development' : undefined),
    } as unknown as ConfigService;

    const prisma = {
      user: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'u1',
          tenantId: 't1',
          employeeId: 'MET-0001',
          email: 'admin@metroexpress.us',
          status: UserStatus.ACTIVE,
        }),
        update: updateUser,
      },
      authToken: {
        updateMany: updateManyTokens,
        create: createToken,
        findUnique: jest.fn().mockImplementation(({ where }: { where: { tokenHash: string } }) => {
          if (where.tokenHash === savedHash) {
            return Promise.resolve({
              id: 'tok-1',
              userId: 'u1',
              type: 'PASSWORD_RESET',
              usedAt: null,
              expiresAt: new Date(Date.now() + 60_000),
            });
          }
          return Promise.resolve(null);
        }),
        update: updateToken,
      },
      userSession: { updateMany: updateManySessions },
      $transaction: jest.fn().mockImplementation((fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          user: { update: updateUser },
          authToken: { updateMany: updateManyTokens, create: createToken, update: updateToken },
          userSession: { updateMany: updateManySessions },
        }),
      ),
    } as unknown as PrismaService;

    const service = new AuthService(prisma, devConfig);
    const reqRes = await service.requestPasswordReset('met-0001');
    expect(reqRes.accepted).toBe(true);
    expect(reqRes.expiresInSeconds).toBe(120);
    expect(reqRes.maskedEmail).toBe('a***n@metroexpress.us');
    expect(reqRes.devOtp).toMatch(/^\d{6}$/);

    await expect(service.verifyResetOtp('MET-0001', reqRes.devOtp!)).resolves.toEqual({
      valid: true,
    });
    await expect(service.verifyResetOtp('MET-0001', '000000')).rejects.toThrow(BadRequestException);

    await expect(
      service.resetPassword({
        employeeId: 'MET-0001',
        otp: reqRes.devOtp!,
        newPassword: 'NewPassword123!',
      }),
    ).resolves.toEqual({ reset: true });
    expect(updateUser).toHaveBeenCalled();
    expect(updateManySessions).toHaveBeenCalled();
  });

  it('accepts static fallback OTP 1234 for password reset verification and reset', async () => {
    const updateManyTokens = jest.fn().mockResolvedValue({ count: 1 });
    const updateUser = jest.fn().mockResolvedValue({ id: 'u1' });
    const updateManySessions = jest.fn().mockResolvedValue({ count: 1 });

    const prisma = {
      user: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'u1',
          tenantId: 't1',
          employeeId: 'MET-0001',
          email: 'admin@metroexpress.us',
          status: UserStatus.ACTIVE,
        }),
        update: updateUser,
      },
      authToken: {
        updateMany: updateManyTokens,
      },
      userSession: { updateMany: updateManySessions },
      $transaction: jest.fn().mockImplementation((fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          user: { update: updateUser },
          authToken: { updateMany: updateManyTokens },
          userSession: { updateMany: updateManySessions },
        }),
      ),
    } as unknown as PrismaService;

    const service = new AuthService(prisma, config);
    await expect(service.verifyResetOtp('MET-0001', '1234')).resolves.toEqual({
      valid: true,
    });
    await expect(
      service.resetPassword({
        employeeId: 'MET-0001',
        otp: '1234',
        newPassword: 'NewPassword123!',
      }),
    ).resolves.toEqual({ reset: true });
    expect(updateUser).toHaveBeenCalled();
    expect(updateManyTokens).toHaveBeenCalled();
    expect(updateManySessions).toHaveBeenCalled();
  });

  it('rejects expired sessions during access validation', async () => {
    const prisma = {
      userSession: {
        findUnique: jest.fn().mockResolvedValue({
          id: 's1',
          userId: 'u1',
          tenantId: 't1',
          revokedAt: null,
          expiresAt: new Date(Date.now() - 60_000),
        }),
      },
    } as unknown as PrismaService;

    const service = new AuthService(prisma, config);
    await expect(
      service.validateAccessSession({ sub: 'u1', tid: 't1', sid: 's1', email: 'a@b.ph' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('detects refresh token reuse and revokes the entire token family', async () => {
    const rawRefresh = jwt.sign(
      { sub: 'u1', tid: 't1', sid: 's1', fid: 'fam-1' },
      'test_refresh_secret_12345',
    );
    const updateMany = jest.fn().mockResolvedValue({ count: 2 });

    const prisma = {
      userSession: {
        findUnique: jest.fn().mockResolvedValue({
          id: 's1',
          userId: 'u1',
          tenantId: 't1',
          familyId: 'fam-1',
          refreshTokenHash: sha256(rawRefresh),
          revokedAt: new Date(Date.now() - 5000), // already rotated/revoked
          expiresAt: new Date(Date.now() + 60_000),
        }),
        updateMany,
      },
    } as unknown as PrismaService;

    const service = new AuthService(prisma, config);
    await expect(service.refreshSession(rawRefresh, {})).rejects.toThrow(UnauthorizedException);
    expect(updateMany).toHaveBeenCalledWith({
      where: { familyId: 'fam-1', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it('rotates refresh token cleanly on valid refresh', async () => {
    const rawRefresh = jwt.sign(
      { sub: 'u1', tid: 't1', sid: 's1', fid: 'fam-1' },
      'test_refresh_secret_12345',
    );
    const sessionUpdate = jest.fn();
    const sessionCreate = jest.fn();

    const prisma = {
      userSession: {
        findUnique: jest.fn().mockResolvedValue({
          id: 's1',
          userId: 'u1',
          tenantId: 't1',
          familyId: 'fam-1',
          refreshTokenHash: sha256(rawRefresh),
          revokedAt: null,
          expiresAt: new Date(Date.now() + 60_000),
          ipAddress: '127.0.0.1',
          userAgent: 'jest',
        }),
      },
      user: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'u1',
          tenantId: 't1',
          email: 'admin@metroexpress.ph',
          firstName: 'Mateo',
          lastName: 'Reyes',
          phone: null,
          status: UserStatus.ACTIVE,
          isPlatformAdmin: false,
          emailVerifiedAt: new Date(),
          tenant: {
            name: 'MetroExpress',
            slug: 'metroexpress-ph',
            businessType: 'COURIER',
            status: TenantStatus.ACTIVE,
          },
          roleAssignments: [],
          locationAssignments: [],
        }),
      },
      $transaction: jest.fn(async (cb) =>
        cb({
          userSession: { update: sessionUpdate, create: sessionCreate },
        }),
      ),
    } as unknown as PrismaService;

    const service = new AuthService(prisma, config);
    const bundle = await service.refreshSession(rawRefresh, {});

    expect(bundle.accessToken).toBeTruthy();
    expect(bundle.refreshToken).not.toBe(rawRefresh);
    expect(sessionUpdate).toHaveBeenCalled();
    expect(sessionCreate).toHaveBeenCalled();
  });

  it('prevents cross-tenant user and role access', async () => {
    const prisma = {
      user: { findFirst: jest.fn().mockResolvedValue(null) },
      role: { findFirst: jest.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;

    const usersService = new UsersService(prisma);
    const rolesService = new RolesService(prisma);

    await expect(usersService.getUserById('tenant-a', 'user-in-tenant-b')).rejects.toThrow(
      'User not found',
    );
    await expect(
      rolesService.updateRole('tenant-a', 'actor-a', 'role-in-tenant-b', { name: 'Hacked' }),
    ).rejects.toThrow('Role not found');
  });
});
