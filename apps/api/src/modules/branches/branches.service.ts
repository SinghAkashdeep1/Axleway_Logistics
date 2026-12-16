import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import type { CreateBranchDto, UpdateBranchDto } from './dto/branch.dto';

@Injectable()
export class BranchesService {
  constructor(private readonly prisma: PrismaService) {}

  async listBranches(tenantId: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.branch.findMany({
        where: { tenantId },
        orderBy: { name: 'asc' },
        include: {
          _count: { select: { hubs: true, roleAssignments: true, warehouses: true } },
        },
      }),
    );
  }

  async getBranchDetail(tenantId: string, branchId: string) {
    const branch = await this.prisma.withTenant(tenantId, (tx) =>
      tx.branch.findFirst({
        where: { id: branchId, tenantId },
        include: {
          hubs: true,
          warehouses: true,
          roleAssignments: {
            include: {
              user: {
                select: { id: true, firstName: true, lastName: true, email: true, status: true },
              },
              role: { select: { id: true, name: true, code: true } },
            },
          },
        },
      }),
    );
    if (!branch) {
      throw new NotFoundException({ code: 'BRANCH_NOT_FOUND', message: 'Branch not found' });
    }
    return branch;
  }

  async createBranch(tenantId: string, actorUserId: string, dto: CreateBranchDto) {
    const code = dto.code.trim().toUpperCase();
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.branch.findFirst({ where: { tenantId, code } });
      if (existing) {
        throw new ConflictException({
          code: 'BRANCH_CODE_EXISTS',
          message: `Branch code "${code}" already exists`,
        });
      }

      const company = await tx.company.findFirst({ where: { tenantId, isPrimary: true } });
      if (!company) {
        throw new NotFoundException({
          code: 'COMPANY_NOT_FOUND',
          message: 'Primary company not found',
        });
      }

      const branch = await tx.branch.create({
        data: {
          tenantId,
          companyId: company.id,
          code,
          name: dto.name.trim(),
          addressLine1: dto.addressLine1.trim(),
          city: dto.city.trim(),
          state: dto.state.trim(),
          postalCode: dto.postalCode.trim(),
          phone: dto.phone?.trim() || null,
          email: dto.email?.trim().toLowerCase() || null,
          managerName: dto.managerName?.trim() || null,
          operatingHours: dto.operatingHours?.trim() || 'Mon-Sat 08:00-18:00',
          allowPickup: dto.allowPickup ?? true,
          allowCod: dto.allowCod ?? true,
          isActive: true,
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          actorUserId,
          action: 'BRANCH_CREATED',
          resourceType: 'Branch',
          resourceId: branch.id,
          metadata: { code },
        },
      });

      return branch;
    });
  }

  async updateBranch(
    tenantId: string,
    actorUserId: string,
    branchId: string,
    dto: UpdateBranchDto,
  ) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.branch.findFirst({ where: { id: branchId, tenantId } });
      if (!existing) {
        throw new NotFoundException({ code: 'BRANCH_NOT_FOUND', message: 'Branch not found' });
      }

      const updated = await tx.branch.update({
        where: { id: existing.id },
        data: {
          name: dto.name?.trim() ?? existing.name,
          addressLine1: dto.addressLine1?.trim() ?? existing.addressLine1,
          city: dto.city?.trim() ?? existing.city,
          state: dto.state?.trim() ?? existing.state,
          postalCode: dto.postalCode?.trim() ?? existing.postalCode,
          phone: dto.phone !== undefined ? dto.phone.trim() || null : existing.phone,
          email: dto.email !== undefined ? dto.email.trim().toLowerCase() || null : existing.email,
          managerName:
            dto.managerName !== undefined ? dto.managerName.trim() || null : existing.managerName,
          operatingHours:
            dto.operatingHours !== undefined
              ? dto.operatingHours.trim() || null
              : existing.operatingHours,
          allowPickup: dto.allowPickup ?? existing.allowPickup,
          allowCod: dto.allowCod ?? existing.allowCod,
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          actorUserId,
          action: 'BRANCH_UPDATED',
          resourceType: 'Branch',
          resourceId: updated.id,
        },
      });

      return updated;
    });
  }

  async setBranchStatus(
    tenantId: string,
    actorUserId: string,
    branchId: string,
    isActive: boolean,
  ) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.branch.findFirst({ where: { id: branchId, tenantId } });
      if (!existing) {
        throw new NotFoundException({ code: 'BRANCH_NOT_FOUND', message: 'Branch not found' });
      }

      const updated = await tx.branch.update({
        where: { id: existing.id },
        data: { isActive },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          actorUserId,
          action: isActive ? 'BRANCH_ACTIVATED' : 'BRANCH_DEACTIVATED',
          resourceType: 'Branch',
          resourceId: updated.id,
        },
      });

      return updated;
    });
  }
}
