import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { CodStatus, InvoiceStatus, ShipmentStatus, TicketStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import type { UpdateTenantBrandingDto } from '../super-admin/dto/super-admin.dto';
import type {
  CreateWarehouseDto,
  UpdateCompanyProfileDto,
  UpdateCompanySettingsDto,
} from './dto/company.dto';

@Injectable()
export class CompanyService {
  constructor(private readonly prisma: PrismaService) {}

  async getDashboard(tenantId: string, permissions: string[] = []) {
    const canViewOps = permissions.some((p) =>
      ['shipments:view', 'reports:view', 'deliveries:view', 'pickups:view'].includes(p),
    );
    const canViewAudit = permissions.includes('audit:view');
    const canViewBilling = permissions.includes('billing:view');
    const canViewSupport = permissions.includes('support:view');

    return this.prisma.withTenant(tenantId, async (tx) => {
      const [
        groupedCounts,
        recentActivity,
        inactiveHubs,
        inactiveBranches,
        recentShipments,
        openInvoicesAgg,
        codUnsettledAgg,
        openTicketsCount,
      ] = await Promise.all([
        canViewOps
          ? tx.shipment.groupBy({
              by: ['status'],
              where: { tenantId },
              _count: { _all: true },
            })
          : Promise.resolve([]),
        canViewAudit
          ? tx.auditLog.findMany({
              where: { tenantId },
              orderBy: { createdAt: 'desc' },
              take: 8,
              include: { actorUser: { select: { firstName: true, lastName: true, email: true } } },
            })
          : Promise.resolve([]),
        canViewOps ? tx.hub.count({ where: { tenantId, isActive: false } }) : Promise.resolve(0),
        canViewOps ? tx.branch.count({ where: { tenantId, isActive: false } }) : Promise.resolve(0),
        canViewOps
          ? tx.shipment.findMany({
              where: { tenantId },
              orderBy: { createdAt: 'desc' },
              take: 50,
              select: { createdAt: true, status: true },
            })
          : Promise.resolve([]),
        canViewBilling
          ? tx.shipmentInvoice.aggregate({
              where: { tenantId, status: { in: [InvoiceStatus.DRAFT, InvoiceStatus.ISSUED] } },
              _count: { _all: true },
              _sum: { totalUsd: true },
            })
          : Promise.resolve(null),
        canViewBilling
          ? tx.codRecord.aggregate({
              where: { tenantId, status: CodStatus.COLLECTED },
              _sum: { collectedAmountUsd: true },
            })
          : Promise.resolve(null),
        canViewSupport
          ? tx.supportTicket.count({
              where: { tenantId, status: { in: [TicketStatus.OPEN, TicketStatus.IN_PROGRESS] } },
            })
          : Promise.resolve(null),
      ]);

      let kpis: {
        totalShipments: number;
        pendingPickups: number;
        inTransit: number;
        outForDelivery: number;
        delivered: number;
        failedDeliveries: number;
        rto: number;
      } | null = null;
      let shipmentTrends: Array<{ date: string; count: number }> = [];
      const operationalAlerts: Array<{ severity: 'warning' | 'danger' | 'info'; message: string }> =
        [];

      if (canViewOps) {
        const countMap = new Map<ShipmentStatus, number>();
        let totalShipments = 0;
        for (const row of groupedCounts) {
          countMap.set(row.status, row._count._all);
          totalShipments += row._count._all;
        }

        const pendingPickups = countMap.get(ShipmentStatus.PENDING_PICKUP) ?? 0;
        const inTransit = countMap.get(ShipmentStatus.IN_TRANSIT) ?? 0;
        const outForDelivery = countMap.get(ShipmentStatus.OUT_FOR_DELIVERY) ?? 0;
        const delivered = countMap.get(ShipmentStatus.DELIVERED) ?? 0;
        const failedDeliveries = countMap.get(ShipmentStatus.FAILED_DELIVERY) ?? 0;
        const rto = countMap.get(ShipmentStatus.RTO) ?? 0;

        kpis = {
          totalShipments,
          pendingPickups,
          inTransit,
          outForDelivery,
          delivered,
          failedDeliveries,
          rto,
        };

        const trendMap = new Map<string, number>();
        for (const s of recentShipments) {
          const day = s.createdAt.toISOString().slice(0, 10);
          trendMap.set(day, (trendMap.get(day) ?? 0) + 1);
        }
        shipmentTrends = Array.from(trendMap.entries())
          .map(([date, count]) => ({ date, count }))
          .sort((a, b) => a.date.localeCompare(b.date));

        if (failedDeliveries > 0) {
          operationalAlerts.push({
            severity: 'warning',
            message: `${failedDeliveries} failed delivery shipment(s) require re-dispatch attention.`,
          });
        }
        if (rto > 0) {
          operationalAlerts.push({
            severity: 'danger',
            message: `${rto} shipment(s) currently in Return-to-Origin (RTO) pipeline.`,
          });
        }
        if (inactiveHubs > 0 || inactiveBranches > 0) {
          operationalAlerts.push({
            severity: 'info',
            message: `${inactiveBranches} inactive branch(es) and ${inactiveHubs} inactive hub(s) in network.`,
          });
        }
      }

      return {
        kpis,
        recentActivity,
        shipmentTrends,
        operationalAlerts,
        billingSummary: openInvoicesAgg
          ? {
              openInvoicesCount: openInvoicesAgg._count._all,
              outstandingUsd: Number(openInvoicesAgg._sum.totalUsd ?? 0),
              codUnsettledUsd: Number(codUnsettledAgg?._sum.collectedAmountUsd ?? 0),
            }
          : null,
        supportSummary: openTicketsCount !== null ? { openTicketsCount } : null,
      };
    });
  }

  async getProfile(tenantId: string) {
    const company = await this.prisma.withTenant(tenantId, (tx) =>
      tx.company.findFirst({ where: { tenantId, isPrimary: true } }),
    );
    if (!company) {
      throw new NotFoundException({
        code: 'COMPANY_NOT_FOUND',
        message: 'Primary company profile not found',
      });
    }
    return company;
  }

  async updateProfile(tenantId: string, actorUserId: string, dto: UpdateCompanyProfileDto) {
    const existing = await this.getProfile(tenantId);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const updated = await tx.company.update({
        where: { id: existing.id },
        data: {
          name: dto.name?.trim() ?? existing.name,
          legalName: dto.legalName?.trim() ?? existing.legalName,
          taxId: dto.taxId !== undefined ? dto.taxId.trim() || null : existing.taxId,
          email: dto.email !== undefined ? dto.email.trim().toLowerCase() || null : existing.email,
          phone: dto.phone !== undefined ? dto.phone.trim() || null : existing.phone,
          addressLine1: dto.addressLine1?.trim() ?? existing.addressLine1,
          city: dto.city?.trim() ?? existing.city,
          state: dto.state?.trim() ?? existing.state,
          postalCode: dto.postalCode?.trim() ?? existing.postalCode,
        },
      });
      await tx.auditLog.create({
        data: {
          tenantId,
          actorUserId,
          action: 'COMPANY_PROFILE_UPDATED',
          resourceType: 'Company',
          resourceId: updated.id,
        },
      });
      return updated;
    });
  }

  async getBranding(tenantId: string) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const branding = await tx.tenantBranding.findUnique({ where: { tenantId } });
      if (branding) return branding;
      const tenant = await tx.tenant.findUnique({ where: { id: tenantId } });
      return {
        tenantId,
        displayName: tenant?.name ?? 'Logistics Workspace',
        logoUrl: null,
        primaryColor: '#0a1628',
        accentColor: '#2563eb',
        supportEmail: null,
        supportPhone: null,
        trackingFooterText: null,
      };
    });
  }

  async updateBranding(tenantId: string, actorUserId: string, dto: UpdateTenantBrandingDto) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const branding = await tx.tenantBranding.upsert({
        where: { tenantId },
        update: {
          displayName: dto.displayName.trim(),
          logoUrl: dto.logoUrl?.trim() || null,
          primaryColor: dto.primaryColor,
          accentColor: dto.accentColor,
          supportEmail: dto.supportEmail?.trim() || null,
          supportPhone: dto.supportPhone?.trim() || null,
          trackingFooterText: dto.trackingFooterText?.trim() || null,
        },
        create: {
          tenantId,
          displayName: dto.displayName.trim(),
          logoUrl: dto.logoUrl?.trim() || null,
          primaryColor: dto.primaryColor,
          accentColor: dto.accentColor,
          supportEmail: dto.supportEmail?.trim() || null,
          supportPhone: dto.supportPhone?.trim() || null,
          trackingFooterText: dto.trackingFooterText?.trim() || null,
        },
      });
      await tx.auditLog.create({
        data: {
          tenantId,
          actorUserId,
          action: 'COMPANY_BRANDING_UPDATED',
          resourceType: 'TenantBranding',
          resourceId: branding.id,
        },
      });
      return branding;
    });
  }

  async getSettings(tenantId: string) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const setting = await tx.tenantOperationalSetting.findUnique({ where: { tenantId } });
      if (setting) return setting;
      return {
        tenantId,
        waybillPrefix: 'AXL-US',
        enableCod: true,
        enableBrokerageWorkflow: false,
        enableForwardingWorkflow: false,
        autoAssignDispatch: false,
        slaTargetHours: 48,
      };
    });
  }

  async updateSettings(tenantId: string, actorUserId: string, dto: UpdateCompanySettingsDto) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const setting = await tx.tenantOperationalSetting.upsert({
        where: { tenantId },
        update: {
          waybillPrefix: dto.waybillPrefix.trim().toUpperCase(),
          enableCod: dto.enableCod,
          enableBrokerageWorkflow: dto.enableBrokerageWorkflow,
          enableForwardingWorkflow: dto.enableForwardingWorkflow,
          autoAssignDispatch: dto.autoAssignDispatch,
          slaTargetHours: dto.slaTargetHours,
        },
        create: {
          tenantId,
          waybillPrefix: dto.waybillPrefix.trim().toUpperCase(),
          enableCod: dto.enableCod,
          enableBrokerageWorkflow: dto.enableBrokerageWorkflow,
          enableForwardingWorkflow: dto.enableForwardingWorkflow,
          autoAssignDispatch: dto.autoAssignDispatch,
          slaTargetHours: dto.slaTargetHours,
        },
      });
      await tx.auditLog.create({
        data: {
          tenantId,
          actorUserId,
          action: 'COMPANY_SETTINGS_UPDATED',
          resourceType: 'TenantOperationalSetting',
          resourceId: setting.id,
        },
      });
      return setting;
    });
  }

  async listWarehouses(tenantId: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.warehouse.findMany({
        where: { tenantId },
        orderBy: { name: 'asc' },
        include: { branch: { select: { id: true, code: true, name: true } } },
      }),
    );
  }

  async createWarehouse(tenantId: string, actorUserId: string, dto: CreateWarehouseDto) {
    const code = dto.code.trim().toUpperCase();
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.warehouse.findFirst({ where: { tenantId, code } });
      if (existing) {
        throw new ConflictException({
          code: 'WAREHOUSE_CODE_EXISTS',
          message: `Warehouse code "${code}" already exists`,
        });
      }
      const created = await tx.warehouse.create({
        data: {
          tenantId,
          branchId: dto.branchId ?? null,
          code,
          name: dto.name.trim(),
          addressLine1: dto.addressLine1.trim(),
          city: dto.city.trim(),
          state: dto.state.trim(),
          postalCode: dto.postalCode.trim(),
          capacitySqft: dto.capacitySqft ?? null,
          isActive: true,
        },
      });
      await tx.auditLog.create({
        data: {
          tenantId,
          actorUserId,
          action: 'WAREHOUSE_CREATED',
          resourceType: 'Warehouse',
          resourceId: created.id,
        },
      });
      return created;
    });
  }
}
