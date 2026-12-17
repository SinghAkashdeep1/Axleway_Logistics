import { ConflictException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import {
  InAppNotificationSeverity,
  InquiryStatus,
  InquiryType,
  SubscriptionStatus,
  TenantStatus,
  UserStatus,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../database/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { NotificationsService } from '../notifications/notifications.service';
import type {
  CreateSubscriptionPlanDto,
  CreateTenantDto,
  OnboardCompanyDto,
  UpdatePlatformSettingsDto,
  UpdateTenantBrandingDto,
  UpdateTenantDto,
  UpdateTenantSubscriptionDto,
} from './dto/super-admin.dto';

export interface PlatformSettingsState {
  platformName: string;
  supportEmail: string;
  defaultTrialDays: number;
  allowSelfServiceSignup: boolean;
  maintenanceMode: boolean;
  publicTrackingRateLimitPerMin: number;
  enforceStrongPasswords: boolean;
  updatedAt: string;
}

const DEFAULT_PLATFORM_SETTINGS: PlatformSettingsState = {
  platformName: 'Axleway Logistics SaaS',
  supportEmail: 'support@axleway.us',
  defaultTrialDays: 14,
  allowSelfServiceSignup: false,
  maintenanceMode: false,
  publicTrackingRateLimitPerMin: 60,
  enforceStrongPasswords: true,
  updatedAt: new Date(0).toISOString(),
};

@Injectable()
export class SuperAdminService {
  private platformSettingsCache: PlatformSettingsState = { ...DEFAULT_PLATFORM_SETTINGS };

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly redis?: RedisService,
    @Optional() private readonly notificationsService?: NotificationsService,
  ) {}

  async getDashboard() {
    const [
      totalTenants,
      activeTenants,
      suspendedTenants,
      trialTenants,
      subscriptionCounts,
      totalUsers,
      totalBranches,
      totalShipments,
      recentTenants,
      recentActivity,
    ] = await Promise.all([
      this.prisma.tenant.count({ where: { slug: { not: 'lakasflow-platform' } } }),
      this.prisma.tenant.count({
        where: { status: TenantStatus.ACTIVE, slug: { not: 'lakasflow-platform' } },
      }),
      this.prisma.tenant.count({ where: { status: TenantStatus.SUSPENDED } }),
      this.prisma.tenant.count({ where: { status: TenantStatus.TRIAL } }),
      this.prisma.tenantSubscription.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.user.count({ where: { deletedAt: null, isPlatformAdmin: false } }),
      this.prisma.branch.count(),
      this.prisma.shipment.count(),
      this.prisma.tenant.findMany({
        where: { slug: { not: 'lakasflow-platform' } },
        orderBy: { createdAt: 'desc' },
        take: 5,
        include: { subscription: true },
      }),
      this.prisma.platformActivity.findMany({
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: { targetTenant: { select: { name: true, slug: true } } },
      }),
    ]);

    return {
      metrics: {
        totalCompanies: totalTenants,
        activeCompanies: activeTenants,
        suspendedCompanies: suspendedTenants,
        trialCompanies: trialTenants,
      },
      subscriptionBreakdown: subscriptionCounts.map((s) => ({
        status: s.status,
        count: s._count._all,
      })),
      platformUsage: {
        totalUsers,
        totalBranches,
        totalShipments,
      },
      recentTenants,
      recentActivity,
    };
  }

  async listTenants() {
    return this.prisma.tenant.findMany({
      where: { slug: { not: 'lakasflow-platform' } },
      orderBy: { createdAt: 'desc' },
      include: {
        subscription: true,
        branding: true,
        _count: { select: { users: true, branches: true, shipments: true } },
      },
    });
  }

  async listUsers(filters?: { search?: string; tenantId?: string; status?: string }) {
    const search = filters?.search?.trim();
    const tenantId = filters?.tenantId?.trim();
    const status = filters?.status?.trim().toUpperCase();

    const validStatuses = new Set<string>(Object.values(UserStatus));
    const where: Record<string, unknown> = {
      deletedAt: null,
      isPlatformAdmin: false,
      tenant: { slug: { not: 'lakasflow-platform' } },
    };

    if (tenantId) {
      where.tenantId = tenantId;
    }
    if (status && validStatuses.has(status)) {
      where.status = status as UserStatus;
    }
    if (search) {
      where.OR = [
        { employeeId: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { firstName: { contains: search, mode: 'insensitive' } },
        { lastName: { contains: search, mode: 'insensitive' } },
        { tenant: { name: { contains: search, mode: 'insensitive' } } },
        { tenant: { slug: { contains: search, mode: 'insensitive' } } },
      ];
    }

    const users = await this.prisma.user.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        employeeId: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        status: true,
        lastLoginAt: true,
        createdAt: true,
        tenant: {
          select: {
            id: true,
            name: true,
            slug: true,
            businessType: true,
            status: true,
          },
        },
        roleAssignments: {
          select: {
            role: {
              select: {
                code: true,
                name: true,
              },
            },
          },
        },
      },
    });

    return users.map((u) => ({
      id: u.id,
      employeeId: u.employeeId,
      email: u.email,
      firstName: u.firstName,
      lastName: u.lastName,
      phone: u.phone,
      status: u.status,
      lastLoginAt: u.lastLoginAt,
      createdAt: u.createdAt,
      tenant: u.tenant,
      roles: u.roleAssignments.map((ra) => ra.role),
    }));
  }

  async getTenantDetail(tenantId: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      include: {
        companies: true,
        branches: true,
        hubs: true,
        branding: true,
        subscription: true,
        operationalSetting: true,
        users: {
          select: {
            id: true,
            employeeId: true,
            email: true,
            firstName: true,
            lastName: true,
            status: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'asc' },
          take: 20,
        },
        _count: { select: { users: true, branches: true, hubs: true, shipments: true } },
      },
    });
    if (!tenant) {
      throw new NotFoundException({ code: 'TENANT_NOT_FOUND', message: 'Tenant not found' });
    }
    return tenant;
  }

  async checkSlugAvailability(rawSlug: string) {
    const slug = rawSlug.trim().toLowerCase();
    if (!slug) {
      return { slug, available: false };
    }
    const existing = await this.prisma.tenant.findUnique({
      where: { slug },
      select: { id: true },
    });
    return {
      slug,
      available: !existing,
    };
  }

  async createTenant(actorUserId: string, dto: CreateTenantDto) {
    const slug = dto.slug.trim().toLowerCase();
    const existing = await this.prisma.tenant.findUnique({ where: { slug } });
    if (existing) {
      throw new ConflictException({
        code: 'TENANT_SLUG_EXISTS',
        message: `Slug "${slug}" is taken`,
      });
    }

    const tenant = await this.prisma.$transaction(async (tx) => {
      const created = await tx.tenant.create({
        data: {
          name: dto.name.trim(),
          slug,
          businessType: dto.businessType,
          status: TenantStatus.TRIAL,
        },
      });
      await tx.platformActivity.create({
        data: {
          actorUserId,
          targetTenantId: created.id,
          action: 'TENANT_CREATED',
          summary: `Created tenant ${created.name} (${created.businessType})`,
        },
      });
      return created;
    });

    return tenant;
  }

  async updateTenant(actorUserId: string, tenantId: string, dto: UpdateTenantDto) {
    const existing = await this.prisma.tenant.findUnique({ where: { id: tenantId } });
    if (!existing) {
      throw new NotFoundException({ code: 'TENANT_NOT_FOUND', message: 'Tenant not found' });
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.tenant.update({
        where: { id: tenantId },
        data: {
          name: dto.name?.trim() ?? existing.name,
          businessType: dto.businessType ?? existing.businessType,
        },
      });

      const hasCompanyFields =
        dto.legalName !== undefined ||
        dto.taxId !== undefined ||
        dto.contactEmail !== undefined ||
        dto.contactPhone !== undefined ||
        dto.addressLine1 !== undefined ||
        dto.city !== undefined ||
        dto.state !== undefined ||
        dto.postalCode !== undefined;

      if (hasCompanyFields) {
        const company = await tx.company.findFirst({
          where: { tenantId },
          orderBy: { createdAt: 'asc' },
        });
        if (company) {
          await tx.company.update({
            where: { id: company.id },
            data: {
              ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
              ...(dto.legalName !== undefined ? { legalName: dto.legalName.trim() } : {}),
              ...(dto.taxId !== undefined ? { taxId: dto.taxId.trim() || null } : {}),
              ...(dto.contactEmail !== undefined
                ? { contactEmail: dto.contactEmail.trim().toLowerCase() }
                : {}),
              ...(dto.contactPhone !== undefined ? { contactPhone: dto.contactPhone.trim() } : {}),
              ...(dto.addressLine1 !== undefined ? { addressLine1: dto.addressLine1.trim() } : {}),
              ...(dto.city !== undefined ? { city: dto.city.trim() } : {}),
              ...(dto.state !== undefined ? { state: dto.state.trim() } : {}),
              ...(dto.postalCode !== undefined ? { postalCode: dto.postalCode.trim() } : {}),
            },
          });
        }
      }

      if (
        dto.waybillPrefix !== undefined ||
        dto.enableCod !== undefined ||
        dto.slaTargetHours !== undefined
      ) {
        await tx.tenantOperationalSetting.upsert({
          where: { tenantId },
          update: {
            ...(dto.waybillPrefix !== undefined
              ? { waybillPrefix: dto.waybillPrefix.trim().toUpperCase() }
              : {}),
            ...(dto.enableCod !== undefined ? { enableCod: dto.enableCod } : {}),
            ...(dto.slaTargetHours !== undefined ? { slaTargetHours: dto.slaTargetHours } : {}),
          },
          create: {
            tenantId,
            waybillPrefix: (dto.waybillPrefix || 'AXL-US').trim().toUpperCase(),
            enableCod: dto.enableCod ?? true,
            slaTargetHours: dto.slaTargetHours ?? 48,
          },
        });
      }

      await tx.platformActivity.create({
        data: {
          actorUserId,
          targetTenantId: tenantId,
          action: 'TENANT_UPDATED',
          summary: `Updated tenant ${updated.name}`,
        },
      });
      return updated;
    });
  }

  async setTenantStatus(actorUserId: string, tenantId: string, status: TenantStatus) {
    const existing = await this.prisma.tenant.findUnique({ where: { id: tenantId } });
    if (!existing) {
      throw new NotFoundException({ code: 'TENANT_NOT_FOUND', message: 'Tenant not found' });
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.update({
        where: { id: tenantId },
        data: { status },
      });

      if (status === TenantStatus.SUSPENDED || status === TenantStatus.CANCELLED) {
        await tx.userSession.updateMany({
          where: { tenantId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      await tx.platformActivity.create({
        data: {
          actorUserId,
          targetTenantId: tenantId,
          action: `TENANT_STATUS_${status}`,
          summary: `Changed tenant ${tenant.name} status to ${status}`,
        },
      });

      return tenant;
    });

    await this.notificationsService?.recordActivity({
      isSuperAdmin: true,
      actorUserId,
      tenantId,
      event: 'TENANT_STATUS_UPDATED',
      title: `Tenant ${updated.name} → ${status}`,
      message: `Changed tenant ${updated.name} status to ${status}.`,
      severity:
        status === TenantStatus.SUSPENDED || status === TenantStatus.CANCELLED
          ? InAppNotificationSeverity.WARNING
          : InAppNotificationSeverity.SUCCESS,
      resourceType: 'Tenant',
      resourceId: tenantId,
      actionUrl: `/super-admin/tenants/${tenantId}`,
    });

    return updated;
  }

  async updateSubscription(
    actorUserId: string,
    tenantId: string,
    dto: UpdateTenantSubscriptionDto,
  ) {
    const existing = await this.prisma.tenant.findUnique({ where: { id: tenantId } });
    if (!existing) {
      throw new NotFoundException({ code: 'TENANT_NOT_FOUND', message: 'Tenant not found' });
    }

    return this.prisma.$transaction(async (tx) => {
      const sub = await tx.tenantSubscription.upsert({
        where: { tenantId },
        update: {
          planName: dto.planName,
          status: dto.status,
          billingInterval: dto.billingInterval,
          monthlyShipmentLimit: dto.monthlyShipmentLimit,
          maxBranches: dto.maxBranches,
          maxUsers: dto.maxUsers,
        },
        create: {
          tenantId,
          planName: dto.planName,
          status: dto.status,
          billingInterval: dto.billingInterval,
          monthlyShipmentLimit: dto.monthlyShipmentLimit,
          maxBranches: dto.maxBranches,
          maxUsers: dto.maxUsers,
        },
      });

      await tx.subscriptionHistory.create({
        data: {
          tenantId,
          planName: dto.planName,
          action: 'PLAN_ASSIGNED',
          status: dto.status,
          notes: `Billing interval: ${dto.billingInterval}`,
        },
      });

      const matchedPlan = await tx.subscriptionPlan.findFirst({
        where: {
          OR: [{ code: dto.planName.toUpperCase() }, { name: dto.planName }],
        },
      });

      if (matchedPlan) {
        const amountUsd =
          dto.billingInterval === 'ANNUAL'
            ? Number(matchedPlan.annualPriceUsd)
            : Number(matchedPlan.monthlyPriceUsd);
        const now = new Date();
        const periodEnd = new Date(now);
        periodEnd.setDate(periodEnd.getDate() + (dto.billingInterval === 'ANNUAL' ? 365 : 30));

        await tx.subscriptionInvoice.create({
          data: {
            tenantId,
            invoiceNumber: `SUB-${now.getFullYear()}-${String(Date.now()).slice(-6)}`,
            planName: matchedPlan.name,
            amountUsd,
            currency: 'USD',
            periodStart: now,
            periodEnd,
          },
        });
      }

      await tx.platformActivity.create({
        data: {
          actorUserId,
          targetTenantId: tenantId,
          action: 'TENANT_SUBSCRIPTION_UPDATED',
          summary: `Assigned ${dto.planName} (${dto.status}) to ${existing.name}`,
        },
      });

      return sub;
    });
  }

  async updateBranding(actorUserId: string, tenantId: string, dto: UpdateTenantBrandingDto) {
    const existing = await this.prisma.tenant.findUnique({ where: { id: tenantId } });
    if (!existing) {
      throw new NotFoundException({ code: 'TENANT_NOT_FOUND', message: 'Tenant not found' });
    }

    return this.prisma.$transaction(async (tx) => {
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

      await tx.platformActivity.create({
        data: {
          actorUserId,
          targetTenantId: tenantId,
          action: 'TENANT_BRANDING_UPDATED',
          summary: `Updated branding for ${existing.name}`,
        },
      });

      return branding;
    });
  }

  async getTenantActivity(tenantId: string) {
    const [platformEvents, tenantAudits] = await Promise.all([
      this.prisma.platformActivity.findMany({
        where: { targetTenantId: tenantId },
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
      this.prisma.auditLog.findMany({
        where: { tenantId },
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
    ]);

    return { platformEvents, tenantAudits };
  }

  async onboardCompany(actorUserId: string, dto: OnboardCompanyDto) {
    const slug = dto.slug.trim().toLowerCase();
    const existing = await this.prisma.tenant.findUnique({ where: { slug } });
    if (existing) {
      throw new ConflictException({
        code: 'TENANT_SLUG_EXISTS',
        message: `Organization slug "${slug}" already exists`,
      });
    }

    const adminPasswordHash = await bcrypt.hash(dto.adminPassword, 10);
    const allPermissions = await this.prisma.permission.findMany();

    return this.prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          name: dto.companyName.trim(),
          slug,
          businessType: dto.businessType,
          status: dto.activateImmediately ? TenantStatus.ACTIVE : TenantStatus.TRIAL,
          currency: 'USD',
          timezone: 'America/New_York',
          countryCode: 'US',
        },
      });

      const company = await tx.company.create({
        data: {
          tenantId: tenant.id,
          name: dto.companyName.trim(),
          legalName: dto.legalName.trim(),
          taxId: dto.taxId?.trim() || null,
          email: dto.contactEmail.trim().toLowerCase(),
          phone: dto.contactPhone.trim(),
          addressLine1: dto.addressLine1.trim(),
          city: dto.city.trim(),
          state: dto.state.trim(),
          postalCode: dto.postalCode.trim(),
          isPrimary: true,
        },
      });

      const branch = await tx.branch.create({
        data: {
          tenantId: tenant.id,
          companyId: company.id,
          code: dto.branchCode.trim().toUpperCase(),
          name: dto.branchName.trim(),
          addressLine1: dto.addressLine1.trim(),
          city: dto.city.trim(),
          state: dto.state.trim(),
          postalCode: dto.postalCode.trim(),
          phone: dto.contactPhone.trim(),
          email: dto.contactEmail.trim().toLowerCase(),
          isActive: true,
        },
      });

      const adminRole = await tx.role.create({
        data: {
          tenantId: tenant.id,
          code: 'COMPANY_ADMIN',
          name: 'Company Administrator',
          description: 'Primary tenant administrator',
          isSystem: true,
          isActive: true,
        },
      });

      if (allPermissions.length > 0) {
        await tx.rolePermission.createMany({
          data: allPermissions.map((p) => ({ roleId: adminRole.id, permissionId: p.id })),
        });
      }

      const defaultOperationalRoles: Array<{
        code: string;
        name: string;
        description: string;
        permissionCodes: string[];
      }> = [
        {
          code: 'OPS_DISPATCHER',
          name: 'Operations Dispatcher',
          description: 'Hub dispatch, shipment assignment, and tracking operations',
          permissionCodes: [
            'shipments:view',
            'shipments:create',
            'shipments:update',
            'shipments:assign',
            'deliveries:view',
            'deliveries:assign',
            'deliveries:update',
            'pickups:view',
            'pickups:assign',
            'pickups:update',
            'agents:view',
            'fleet:view',
            'hubs:view',
            'branches:view',
            'zones:view',
          ],
        },
        {
          code: 'DELIVERY_AGENT',
          name: 'Delivery Agent',
          description: 'Last-mile pickup and delivery execution',
          permissionCodes: [
            'deliveries:view',
            'deliveries:update',
            'pickups:view',
            'pickups:update',
            'shipments:view',
            'shipments:update',
            'hubs:view',
            'branches:view',
            'zones:view',
          ],
        },
      ];

      for (const roleDef of defaultOperationalRoles) {
        const createdRole = await tx.role.create({
          data: {
            tenantId: tenant.id,
            code: roleDef.code,
            name: roleDef.name,
            description: roleDef.description,
            isSystem: true,
            isActive: true,
          },
        });
        const matchedPerms = allPermissions.filter((p) =>
          roleDef.permissionCodes.includes(p.code),
        );
        if (matchedPerms.length > 0) {
          await tx.rolePermission.createMany({
            data: matchedPerms.map((p) => ({ roleId: createdRole.id, permissionId: p.id })),
          });
        }
      }

      const slugPrefix =
        tenant.slug
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, '')
          .slice(0, 3) || 'EMP';
      let adminEmployeeId = `${slugPrefix}-0001`;
      for (let seq = 1; seq <= 25; seq += 1) {
        const candidate = `${slugPrefix}-${String(seq).padStart(4, '0')}`;
        const taken = await tx.user.findUnique({
          where: { employeeId: candidate },
          select: { id: true },
        });
        if (!taken) {
          adminEmployeeId = candidate;
          break;
        }
      }

      const adminUser = await tx.user.create({
        data: {
          tenantId: tenant.id,
          employeeId: adminEmployeeId,
          email: dto.adminEmail.trim().toLowerCase(),
          passwordHash: adminPasswordHash,
          firstName: dto.adminFirstName.trim(),
          lastName: dto.adminLastName?.trim() || '',
          phone: dto.contactPhone.trim(),
          status: UserStatus.ACTIVE,
          emailVerifiedAt: new Date(),
        },
      });

      await tx.userRoleAssignment.create({
        data: {
          tenantId: tenant.id,
          userId: adminUser.id,
          roleId: adminRole.id,
          branchId: branch.id,
        },
      });

      await tx.tenantBranding.create({
        data: {
          tenantId: tenant.id,
          displayName: dto.brandingDisplayName.trim(),
          primaryColor: dto.primaryColor,
          accentColor: dto.accentColor,
          supportEmail: dto.contactEmail.trim().toLowerCase(),
          supportPhone: dto.contactPhone.trim(),
        },
      });

      await tx.tenantOperationalSetting.create({
        data: {
          tenantId: tenant.id,
          waybillPrefix: dto.waybillPrefix.trim().toUpperCase(),
          enableCod: dto.enableCod,
          enableBrokerageWorkflow: dto.businessType === 'BROKER',
          enableForwardingWorkflow: dto.businessType === 'FORWARDER',
          slaTargetHours: dto.slaTargetHours,
        },
      });

      await tx.tenantSubscription.create({
        data: {
          tenantId: tenant.id,
          planName: dto.planName.trim(),
          status:
            dto.subscriptionStatus === 'ACTIVE'
              ? SubscriptionStatus.ACTIVE
              : SubscriptionStatus.TRIAL,
          monthlyShipmentLimit: dto.monthlyShipmentLimit,
          maxBranches: dto.maxBranches,
          maxUsers: dto.maxUsers,
        },
      });

      await tx.platformActivity.create({
        data: {
          actorUserId,
          targetTenantId: tenant.id,
          action: 'COMPANY_ONBOARDED',
          summary: `Onboarded ${tenant.name} (${tenant.businessType}) with admin ${adminUser.email}`,
        },
      });

      return {
        tenant,
        company,
        branch,
        adminUser: {
          id: adminUser.id,
          employeeId: adminUser.employeeId,
          email: adminUser.email,
        },
      };
    });
  }

  async listPlans() {
    return this.prisma.subscriptionPlan.findMany({
      orderBy: { monthlyPriceUsd: 'asc' },
    });
  }

  async createPlan(dto: CreateSubscriptionPlanDto) {
    const code = dto.code.trim().toUpperCase();
    const data = {
      code,
      name: dto.name.trim(),
      monthlyPriceUsd: dto.monthlyPriceUsd,
      annualPriceUsd: dto.annualPriceUsd,
      monthlyShipmentLimit: dto.monthlyShipmentLimit,
      maxBranches: dto.maxBranches,
      maxUsers: dto.maxUsers,
      trialDays: dto.trialDays,
      features: dto.features ?? [],
    };

    if (dto.id) {
      return this.prisma.subscriptionPlan.update({
        where: { id: dto.id },
        data,
      });
    }

    return this.prisma.subscriptionPlan.upsert({
      where: { code },
      update: data,
      create: data,
    });
  }

  async getSubscriptionRevenue() {
    const [subscriptions, invoices, history] = await Promise.all([
      this.prisma.tenantSubscription.findMany({
        include: { tenant: { select: { id: true, name: true, status: true } } },
      }),
      this.prisma.subscriptionInvoice.findMany({
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: { tenant: { select: { id: true, name: true } } },
      }),
      this.prisma.subscriptionHistory.findMany({
        orderBy: { createdAt: 'desc' },
        take: 30,
        include: { tenant: { select: { id: true, name: true } } },
      }),
    ]);

    const totalInvoicedUsd = invoices.reduce((sum, inv) => sum + Number(inv.amountUsd), 0);
    return {
      currency: 'USD',
      activeSubscriptions: subscriptions.filter((s) => s.status === 'ACTIVE').length,
      trialSubscriptions: subscriptions.filter((s) => s.status === 'TRIAL').length,
      totalInvoicedUsd,
      invoices,
      history,
    };
  }

  async listInquiries(filters: { status?: string; inquiryType?: string }) {
    const status =
      filters.status && Object.values(InquiryStatus).includes(filters.status as InquiryStatus)
        ? (filters.status as InquiryStatus)
        : undefined;
    const inquiryType =
      filters.inquiryType && Object.values(InquiryType).includes(filters.inquiryType as InquiryType)
        ? (filters.inquiryType as InquiryType)
        : undefined;

    const inquiries = await this.prisma.marketingInquiry.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(inquiryType ? { inquiryType } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });

    return {
      inquiries,
      counts: {
        total: inquiries.length,
        newCount: inquiries.filter((i) => i.status === 'NEW').length,
      },
    };
  }

  async updateInquiryStatus(id: string, status: InquiryStatus) {
    const existing = await this.prisma.marketingInquiry.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException({
        code: 'INQUIRY_NOT_FOUND',
        message: 'Marketing inquiry not found',
      });
    }
    const updated = await this.prisma.marketingInquiry.update({
      where: { id },
      data: { status },
    });

    await this.notificationsService?.recordActivity({
      isSuperAdmin: true,
      event: 'INQUIRY_STATUS_UPDATED',
      title: `Inquiry ${updated.referenceId ?? updated.id} → ${status}`,
      message: `${updated.fullName} (${updated.companyName}) marked as ${status}.`,
      severity: InAppNotificationSeverity.INFO,
      resourceType: 'MarketingInquiry',
      resourceId: updated.id,
      actionUrl: '/super-admin/inquiries',
    });

    return updated;
  }

  async getPlatformSettings(): Promise<PlatformSettingsState> {
    try {
      if (this.redis) {
        const client = this.redis.getClient();
        if (client.status === 'wait') await client.connect();
        const raw = await client.get('platform:settings:v1');
        if (raw) {
          return { ...DEFAULT_PLATFORM_SETTINGS, ...JSON.parse(raw) };
        }
      }
    } catch {
      // Fallback to in-memory cache when Redis is unavailable
    }
    return this.platformSettingsCache;
  }

  async updatePlatformSettings(
    actorUserId: string,
    dto: UpdatePlatformSettingsDto,
  ): Promise<PlatformSettingsState> {
    const current = await this.getPlatformSettings();
    const next: PlatformSettingsState = {
      ...current,
      ...Object.fromEntries(Object.entries(dto).filter(([, v]) => v !== undefined)),
      updatedAt: new Date().toISOString(),
    };
    this.platformSettingsCache = next;

    try {
      if (this.redis) {
        const client = this.redis.getClient();
        if (client.status === 'wait') await client.connect();
        await client.set('platform:settings:v1', JSON.stringify(next));
      }
    } catch {
      // Fallback already updated in memory
    }

    await this.prisma.platformActivity.create({
      data: {
        actorUserId,
        action: 'PLATFORM_SETTINGS_UPDATED',
        summary: 'Updated global SaaS platform settings',
        metadata: next as unknown as Record<string, never>,
      },
    });

    return next;
  }
}
