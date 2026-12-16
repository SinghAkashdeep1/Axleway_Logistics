import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { RoleSummary } from '@logistics/shared-types';
import { PrismaService } from '../../database/prisma.service';
import type { CreateRoleDto, UpdateRoleDto } from './dto/role.dto';

@Injectable()
export class RolesService {
  constructor(private readonly prisma: PrismaService) {}

  async listRoles(tenantId: string): Promise<RoleSummary[]> {
    const roles = await this.prisma.role.findMany({
      where: { tenantId },
      orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
      include: {
        rolePermissions: { include: { permission: true } },
      },
    });

    return roles.map((r) => ({
      id: r.id,
      tenantId: r.tenantId,
      code: r.code,
      name: r.name,
      description: r.description,
      isSystem: r.isSystem,
      isActive: r.isActive,
      permissions: r.rolePermissions.map((rp) => rp.permission.code),
    }));
  }

  async createRole(
    tenantId: string,
    actorUserId: string,
    dto: CreateRoleDto,
  ): Promise<RoleSummary> {
    const code = dto.code.trim().toUpperCase().replace(/\s+/g, '_');

    const existing = await this.prisma.role.findFirst({
      where: { tenantId, code },
    });
    if (existing) {
      throw new ConflictException({
        code: 'ROLE_CODE_EXISTS',
        message: `Role code "${code}" already exists in this tenant`,
      });
    }

    const permissionRows = dto.permissionCodes?.length
      ? await this.prisma.permission.findMany({
          where: { code: { in: dto.permissionCodes } },
        })
      : [];

    const role = await this.prisma.$transaction(async (tx) => {
      const created = await tx.role.create({
        data: {
          tenantId,
          code,
          name: dto.name.trim(),
          description: dto.description?.trim() ?? null,
          isSystem: false,
          isActive: true,
        },
      });

      if (permissionRows.length > 0) {
        await tx.rolePermission.createMany({
          data: permissionRows.map((p) => ({ roleId: created.id, permissionId: p.id })),
        });
      }

      await tx.auditLog.create({
        data: {
          tenantId,
          actorUserId,
          action: 'ROLE_CREATED',
          resourceType: 'Role',
          resourceId: created.id,
          metadata: { code, permissionCount: permissionRows.length },
        },
      });

      return created;
    });

    return {
      id: role.id,
      tenantId: role.tenantId,
      code: role.code,
      name: role.name,
      description: role.description,
      isSystem: role.isSystem,
      isActive: role.isActive,
      permissions: permissionRows.map((p) => p.code),
    };
  }

  async updateRole(
    tenantId: string,
    actorUserId: string,
    roleId: string,
    dto: UpdateRoleDto,
  ): Promise<RoleSummary> {
    const existing = await this.prisma.role.findFirst({
      where: { id: roleId, tenantId },
      include: { rolePermissions: { include: { permission: true } } },
    });
    if (!existing) {
      throw new NotFoundException({ code: 'ROLE_NOT_FOUND', message: 'Role not found' });
    }

    const updated = await this.prisma.role.update({
      where: { id: existing.id },
      data: {
        name: dto.name?.trim() ?? existing.name,
        description: dto.description !== undefined ? dto.description.trim() : existing.description,
      },
      include: { rolePermissions: { include: { permission: true } } },
    });

    await this.prisma.auditLog.create({
      data: {
        tenantId,
        actorUserId,
        action: 'ROLE_UPDATED',
        resourceType: 'Role',
        resourceId: updated.id,
      },
    });

    return {
      id: updated.id,
      tenantId: updated.tenantId,
      code: updated.code,
      name: updated.name,
      description: updated.description,
      isSystem: updated.isSystem,
      isActive: updated.isActive,
      permissions: updated.rolePermissions.map((rp) => rp.permission.code),
    };
  }

  async setRoleStatus(
    tenantId: string,
    actorUserId: string,
    roleId: string,
    isActive: boolean,
  ): Promise<RoleSummary> {
    const existing = await this.prisma.role.findFirst({
      where: { id: roleId, tenantId },
    });
    if (!existing) {
      throw new NotFoundException({ code: 'ROLE_NOT_FOUND', message: 'Role not found' });
    }
    if (existing.isSystem && existing.code === 'COMPANY_ADMIN' && !isActive) {
      throw new ForbiddenException({
        code: 'CANNOT_DEACTIVATE_ADMIN_ROLE',
        message: 'Primary Company Administrator role cannot be deactivated',
      });
    }

    const updated = await this.prisma.role.update({
      where: { id: existing.id },
      data: { isActive },
      include: { rolePermissions: { include: { permission: true } } },
    });

    await this.prisma.auditLog.create({
      data: {
        tenantId,
        actorUserId,
        action: isActive ? 'ROLE_ACTIVATED' : 'ROLE_DEACTIVATED',
        resourceType: 'Role',
        resourceId: updated.id,
      },
    });

    return {
      id: updated.id,
      tenantId: updated.tenantId,
      code: updated.code,
      name: updated.name,
      description: updated.description,
      isSystem: updated.isSystem,
      isActive: updated.isActive,
      permissions: updated.rolePermissions.map((rp) => rp.permission.code),
    };
  }

  async assignPermissions(
    tenantId: string,
    actorUserId: string,
    roleId: string,
    permissionCodes: string[],
  ): Promise<RoleSummary> {
    const existing = await this.prisma.role.findFirst({
      where: { id: roleId, tenantId },
    });
    if (!existing) {
      throw new NotFoundException({ code: 'ROLE_NOT_FOUND', message: 'Role not found' });
    }

    const permissions = await this.prisma.permission.findMany({
      where: { code: { in: permissionCodes } },
    });

    if (permissions.length !== new Set(permissionCodes).size) {
      throw new BadRequestException({
        code: 'INVALID_PERMISSIONS',
        message: 'One or more permission codes are invalid',
      });
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId: existing.id } });
      if (permissions.length > 0) {
        await tx.rolePermission.createMany({
          data: permissions.map((p) => ({ roleId: existing.id, permissionId: p.id })),
        });
      }
      await tx.auditLog.create({
        data: {
          tenantId,
          actorUserId,
          action: 'ROLE_PERMISSIONS_UPDATED',
          resourceType: 'Role',
          resourceId: existing.id,
          metadata: { permissionCodes },
        },
      });
    });

    return {
      id: existing.id,
      tenantId: existing.tenantId,
      code: existing.code,
      name: existing.name,
      description: existing.description,
      isSystem: existing.isSystem,
      isActive: existing.isActive,
      permissions: permissions.map((p) => p.code),
    };
  }

  async duplicateRole(tenantId: string, actorUserId: string, roleId: string): Promise<RoleSummary> {
    const source = await this.prisma.role.findFirst({
      where: { id: roleId, tenantId },
      include: { rolePermissions: { include: { permission: true } } },
    });
    if (!source) {
      throw new NotFoundException({ code: 'ROLE_NOT_FOUND', message: 'Source role not found' });
    }

    const suffix = Math.floor(100 + Math.random() * 900);
    const newCode = `${source.code}_COPY_${suffix}`.slice(0, 64);

    return this.createRole(tenantId, actorUserId, {
      code: newCode,
      name: `${source.name} (Copy)`.slice(0, 100),
      description: source.description ?? undefined,
      permissionCodes: source.rolePermissions.map((rp) => rp.permission.code),
    });
  }
}
