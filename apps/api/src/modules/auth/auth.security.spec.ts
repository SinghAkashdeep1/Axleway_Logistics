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
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'u1',
            tenantId: 't1',
            email: 'suspended@metroexpress.ph',
            passwordHash: hash,
            status: UserStatus.SUSPENDED,
            tenant: { status: TenantStatus.ACTIVE },
            roleAssignments: [],
            locationAssignments: [],
          },
        ]),
      },
      loginActivity: { create: jest.fn() },
    } as unknown as PrismaService;

    const service = new AuthService(prisma, config);
    await expect(
      service.login({ email: 'suspended@metroexpress.ph', password: 'Password123!' }, {}),
    ).rejects.toThrow(ForbiddenException);
  });

  it('requires tenantSlug when the same email exists in multiple organizations', async () => {
    const loginActivityCreate = jest.fn();
    const prisma = {
      user: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'u1', tenantId: 't1', email: 'shared@company.us' },
          { id: 'u2', tenantId: 't2', email: 'shared@company.us' },
        ]),
      },
      loginActivity: { create: loginActivityCreate },
    } as unknown as PrismaService;

    const service = new AuthService(prisma, config);
    await expect(
      service.login({ email: 'shared@company.us', password: 'Password123!' }, {}),
    ).rejects.toThrow(BadRequestException);
    expect(loginActivityCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        email: 'shared@company.us',
        success: false,
        failureReason: 'TENANT_SLUG_REQUIRED',
      }),
    });
  });

  it('scopes login by tenantSlug when provided for a multi-organization email', async () => {
    const hash = await bcrypt.hash('Password123!', 4);
    const findFirst = jest.fn().mockResolvedValue({
      id: 'u2',
      tenantId: 't2',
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
      service.login(
        { email: 'shared@company.us', password: 'Password123!', tenantSlug: 'PacificPort-US' },
        {},
      ),
    ).rejects.toThrow(ForbiddenException);
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          email: 'shared@company.us',
          deletedAt: null,
          tenant: { slug: 'pacificport-us' },
        },
      }),
    );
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
