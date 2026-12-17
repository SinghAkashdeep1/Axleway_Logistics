import { ConflictException, ForbiddenException } from '@nestjs/common';
import type { AuthUserProfile } from '@logistics/shared-types';
import type { PrismaService } from '../../database/prisma.service';
import { UsersService } from './users.service';

function makeActor(overrides: Partial<AuthUserProfile> = {}): AuthUserProfile {
  return {
    id: 'actor-1',
    tenantId: 'tenant-1',
    tenantName: 'MetroExpress',
    tenantSlug: 'metroexpress',
    businessType: 'COURIER',
    employeeId: 'MET-0001',
    email: 'admin@metro.test',
    firstName: 'Alex',
    lastName: 'Admin',
    phone: null,
    status: 'ACTIVE',
    isPlatformAdmin: false,
    emailVerifiedAt: null,
    roles: [{ id: 'role-admin', code: 'COMPANY_ADMIN', name: 'Company Administrator' }],
    permissions: ['users:view', 'users:create', 'users:update', 'users:assign'],
    locations: [],
    ...overrides,
  };
}

describe('UsersService — hierarchy, multi-company email & multi-role', () => {
  it('blocks duplicate email within the same organization but allows same email in another organization', async () => {
    const findFirst = jest
      .fn()
      .mockResolvedValueOnce({ id: 'existing-u1', tenantId: 'tenant-1', email: 'ops@shared.test' })
      .mockResolvedValueOnce(null);

    const userCreate = jest.fn().mockResolvedValue({
      id: 'u-tenant-2',
      tenantId: 'tenant-2',
      employeeId: 'PAC-0001',
      email: 'ops@shared.test',
      firstName: 'Sam',
      lastName: 'Ops',
      status: 'ACTIVE',
    });

    const prisma = {
      user: {
        findFirst,
      },
      role: { findMany: jest.fn().mockResolvedValue([]) },
      $transaction: jest.fn(async (cb) =>
        cb({
          user: {
            findUnique: jest.fn().mockResolvedValue(null),
            create: userCreate,
          },
          tenant: { findUnique: jest.fn().mockResolvedValue({ slug: 'pacific' }) },
          userRoleAssignment: { createMany: jest.fn() },
          auditLog: { create: jest.fn() },
        }),
      ),
    } as unknown as PrismaService;

    const service = new UsersService(prisma);
    jest.spyOn(service, 'getUserById').mockResolvedValue({
      id: 'u-tenant-2',
      tenantId: 'tenant-2',
      employeeId: 'PAC-0001',
      email: 'ops@shared.test',
      firstName: 'Sam',
      lastName: 'Ops',
      phone: null,
      status: 'ACTIVE',
      emailVerifiedAt: null,
      lastLoginAt: null,
      createdAt: new Date().toISOString(),
      roles: [],
      locations: [],
    });

    await expect(
      service.createUser('tenant-1', 'admin-1', {
        email: 'ops@shared.test',
        password: 'Password123!',
        firstName: 'Sam',
      }),
    ).rejects.toThrow(ConflictException);

    const created = await service.createUser('tenant-2', 'admin-2', {
      email: 'ops@shared.test',
      password: 'Password123!',
      firstName: 'Sam',
      employeeId: 'PAC-0001',
    });

    expect(created.email).toBe('ops@shared.test');
    expect(userCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          tenantId: 'tenant-2',
          parentUserId: 'admin-2',
          email: 'ops@shared.test',
        }),
      }),
    );
  });

  it('assigns multiple roles to a user during creation', async () => {
    const roleCreateMany = jest.fn();
    const prisma = {
      user: { findFirst: jest.fn().mockResolvedValue(null) },
      role: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'r1', code: 'DISPATCHER', name: 'Dispatcher' },
          { id: 'r2', code: 'FINANCE', name: 'Finance' },
        ]),
      },
      $transaction: jest.fn(async (cb) =>
        cb({
          user: {
            findUnique: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue({
              id: 'u-multi',
              tenantId: 'tenant-1',
              employeeId: 'MET-0009',
              email: 'multi@metro.test',
              firstName: 'Multi',
              lastName: 'Role',
            }),
          },
          tenant: { findUnique: jest.fn().mockResolvedValue({ slug: 'metro' }) },
          userRoleAssignment: { createMany: roleCreateMany },
          auditLog: { create: jest.fn() },
        }),
      ),
    } as unknown as PrismaService;

    const service = new UsersService(prisma);
    jest.spyOn(service, 'getUserById').mockResolvedValue({
      id: 'u-multi',
      tenantId: 'tenant-1',
      employeeId: 'MET-0009',
      email: 'multi@metro.test',
      firstName: 'Multi',
      lastName: 'Role',
      phone: null,
      status: 'ACTIVE',
      emailVerifiedAt: null,
      lastLoginAt: null,
      createdAt: new Date().toISOString(),
      roles: [
        { id: 'r1', code: 'DISPATCHER', name: 'Dispatcher' },
        { id: 'r2', code: 'FINANCE', name: 'Finance' },
      ],
      locations: [],
    });

    const user = await service.createUser('tenant-1', 'admin-1', {
      email: 'multi@metro.test',
      password: 'Password123!',
      firstName: 'Multi',
      employeeId: 'MET-0009',
      roleIds: ['r1', 'r2'],
    });

    expect(roleCreateMany).toHaveBeenCalledWith({
      data: [
        { tenantId: 'tenant-1', userId: 'u-multi', roleId: 'r1' },
        { tenantId: 'tenant-1', userId: 'u-multi', roleId: 'r2' },
      ],
    });
    expect(user.roles).toHaveLength(2);
  });

  it('scopes non-root parent admin to only their child/descendant users and blocks managing parent/sibling users', async () => {
    const hierarchyRows = [
      { id: 'root-admin', parentUserId: null },
      { id: 'branch-mgr', parentUserId: 'root-admin' },
      { id: 'child-disp', parentUserId: 'branch-mgr' },
      { id: 'grandchild-rider', parentUserId: 'child-disp' },
      { id: 'other-mgr', parentUserId: 'root-admin' },
    ];

    const findMany = jest.fn().mockImplementation((args: { select?: unknown }) => {
      if (args?.select) {
        return Promise.resolve(hierarchyRows);
      }
      return Promise.resolve([]);
    });

    const prisma = {
      user: {
        findMany,
        count: jest.fn().mockResolvedValue(0),
        findFirst: jest.fn().mockResolvedValue({
          id: 'child-disp',
          tenantId: 'tenant-1',
          email: 'disp@metro.test',
        }),
      },
      $transaction: jest.fn(async (cb) =>
        cb({
          user: { update: jest.fn() },
          userSession: { updateMany: jest.fn() },
          auditLog: { create: jest.fn() },
        }),
      ),
    } as unknown as PrismaService;

    const service = new UsersService(prisma);
    const branchManager = makeActor({
      id: 'branch-mgr',
      roles: [{ id: 'r-mgr', code: 'BRANCH_MANAGER', name: 'Branch Manager' }],
    });

    await service.listUsers('tenant-1', 1, 20, undefined, branchManager);

    const listCall = findMany.mock.calls.find((c) => !c[0]?.select)?.[0];
    expect(listCall.where.id.in).toEqual(
      expect.arrayContaining(['branch-mgr', 'child-disp', 'grandchild-rider']),
    );
    expect(listCall.where.id.in).not.toContain('root-admin');
    expect(listCall.where.id.in).not.toContain('other-mgr');

    await expect(
      service.updateUserStatus('tenant-1', 'branch-mgr', 'other-mgr', 'SUSPENDED', undefined, branchManager),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.updateUserStatus('tenant-1', 'branch-mgr', 'root-admin', 'SUSPENDED', undefined, branchManager),
    ).rejects.toThrow(ForbiddenException);
  });
});

