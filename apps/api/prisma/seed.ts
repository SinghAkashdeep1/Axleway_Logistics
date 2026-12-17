import {
  BillingInterval,
  BusinessType,
  HubType,
  LocationType,
  PrismaClient,
  ShipmentStatus,
  SubscriptionStatus,
  TenantStatus,
  UserStatus,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function ensureShipmentTimelineEvents(shipment: {
  id: string;
  tenantId: string;
  trackingNumber: string;
  status: ShipmentStatus;
  originCity: string;
  originState: string;
  destinationCity: string;
  destinationState: string;
}) {
  const existingCount = await prisma.shipmentEvent.count({
    where: { shipmentId: shipment.id },
  });
  if (existingCount > 0) return;

  const origin = `${shipment.originCity}, ${shipment.originState}`;
  const destination = `${shipment.destinationCity}, ${shipment.destinationState}`;
  const baseTime = Date.now() - 48 * 60 * 60 * 1000;
  const atHour = (hours: number) => new Date(baseTime + hours * 60 * 60 * 1000);

  const milestones: Array<{
    status: string;
    previousStatus: string | null;
    newStatus: string;
    location: string;
    description: string;
    occurredAt: Date;
  }> = [
    {
      status: ShipmentStatus.PENDING_PICKUP,
      previousStatus: null,
      newStatus: ShipmentStatus.PENDING_PICKUP,
      location: origin,
      description: 'Shipment booked and scheduled for origin pickup',
      occurredAt: atHour(0),
    },
  ];

  if (shipment.status !== ShipmentStatus.PENDING_PICKUP) {
    milestones.push({
      status: ShipmentStatus.PICKED_UP,
      previousStatus: ShipmentStatus.PENDING_PICKUP,
      newStatus: ShipmentStatus.PICKED_UP,
      location: origin,
      description: 'Parcel collected by origin courier and scanned into facility',
      occurredAt: atHour(6),
    });
    milestones.push({
      status: ShipmentStatus.IN_TRANSIT,
      previousStatus: ShipmentStatus.PICKED_UP,
      newStatus: ShipmentStatus.IN_TRANSIT,
      location: `${shipment.originCity} Regional Hub`,
      description: `Departed origin hub en route to ${destination}`,
      occurredAt: atHour(16),
    });
  }

  if (
    shipment.status === ShipmentStatus.OUT_FOR_DELIVERY ||
    shipment.status === ShipmentStatus.DELIVERED ||
    shipment.status === ShipmentStatus.FAILED_DELIVERY ||
    shipment.status === ShipmentStatus.RTO
  ) {
    milestones.push({
      status: ShipmentStatus.OUT_FOR_DELIVERY,
      previousStatus: ShipmentStatus.IN_TRANSIT,
      newStatus: ShipmentStatus.OUT_FOR_DELIVERY,
      location: destination,
      description: 'Arrived at destination facility and dispatched with delivery courier',
      occurredAt: atHour(36),
    });
  }

  if (shipment.status === ShipmentStatus.DELIVERED) {
    milestones.push({
      status: ShipmentStatus.DELIVERED,
      previousStatus: ShipmentStatus.OUT_FOR_DELIVERY,
      newStatus: ShipmentStatus.DELIVERED,
      location: destination,
      description: 'Delivered to recipient and proof of delivery recorded',
      occurredAt: atHour(42),
    });
  } else if (shipment.status === ShipmentStatus.FAILED_DELIVERY) {
    milestones.push({
      status: ShipmentStatus.FAILED_DELIVERY,
      previousStatus: ShipmentStatus.OUT_FOR_DELIVERY,
      newStatus: ShipmentStatus.FAILED_DELIVERY,
      location: destination,
      description: 'Delivery attempted; recipient unavailable for signature',
      occurredAt: atHour(40),
    });
  } else if (shipment.status === ShipmentStatus.RTO) {
    milestones.push({
      status: ShipmentStatus.FAILED_DELIVERY,
      previousStatus: ShipmentStatus.OUT_FOR_DELIVERY,
      newStatus: ShipmentStatus.FAILED_DELIVERY,
      location: destination,
      description: 'Delivery attempted; unable to complete handoff',
      occurredAt: atHour(39),
    });
    milestones.push({
      status: ShipmentStatus.RTO,
      previousStatus: ShipmentStatus.FAILED_DELIVERY,
      newStatus: ShipmentStatus.RTO,
      location: origin,
      description: 'Return-to-origin initiated after failed delivery attempts',
      occurredAt: atHour(46),
    });
  }

  await prisma.shipmentEvent.createMany({
    data: milestones.map((m, idx) => ({
      tenantId: shipment.tenantId,
      shipmentId: shipment.id,
      eventType: 'STATUS_CHANGE',
      previousStatus: m.previousStatus,
      newStatus: m.newStatus,
      status: m.status,
      location: m.location,
      description: m.description,
      idempotencyKey: `seed-event-${shipment.trackingNumber}-${idx}`,
      occurredAt: m.occurredAt,
    })),
    skipDuplicates: true,
  });
}

const PERMISSION_RESOURCES = [
  'tenants',
  'users',
  'roles',
  'permissions',
  'branches',
  'hubs',
  'warehouses',
  'zones',
  'bookings',
  'shipments',
  'pickups',
  'deliveries',
  'agents',
  'fleet',
  'customers',
  'pricing',
  'billing',
  'support',
  'notifications',
  'reports',
  'audit',
  'settings',
] as const;

const PERMISSION_ACTIONS = [
  'view',
  'create',
  'update',
  'delete',
  'export',
  'approve',
  'assign',
  'manage_settings',
] as const;

async function main(): Promise<void> {
  console.log('Seeding Phase 2 RBAC, Multi-Tenant Users, and US Logistics data...');

  for (const resource of PERMISSION_RESOURCES) {
    for (const action of PERMISSION_ACTIONS) {
      const code = `${resource}:${action}`;
      await prisma.permission.upsert({
        where: { code },
        update: { description: `${action} access for ${resource}` },
        create: {
          code,
          resource,
          action,
          description: `${action} access for ${resource}`,
        },
      });
    }
  }

  // Keep legacy Phase 0 codes if referenced
  for (const legacy of [
    { code: 'tenants:read', resource: 'tenants', action: 'read' },
    { code: 'tenants:write', resource: 'tenants', action: 'write' },
    { code: 'users:read', resource: 'users', action: 'read' },
    { code: 'users:write', resource: 'users', action: 'write' },
    { code: 'hubs:read', resource: 'hubs', action: 'read' },
    { code: 'hubs:write', resource: 'hubs', action: 'write' },
    { code: 'audit:read', resource: 'audit', action: 'read' },
  ]) {
    await prisma.permission.upsert({
      where: { code: legacy.code },
      update: {},
      create: { ...legacy, description: `${legacy.action} ${legacy.resource}` },
    });
  }

  const allPermissions = await prisma.permission.findMany();

  const courierTenant = await prisma.tenant.upsert({
    where: { slug: 'metroexpress-us' },
    update: {},
    create: {
      name: 'MetroExpress Courier Inc.',
      slug: 'metroexpress-us',
      businessType: BusinessType.COURIER,
      status: TenantStatus.ACTIVE,
      currency: 'USD',
      timezone: 'America/New_York',
      countryCode: 'US',
    },
  });

  const brokerTenant = await prisma.tenant.upsert({
    where: { slug: 'pacificport-brokerage' },
    update: {},
    create: {
      name: 'Pacific Port Customs Brokerage',
      slug: 'pacificport-brokerage',
      businessType: BusinessType.BROKER,
      status: TenantStatus.ACTIVE,
      currency: 'USD',
      timezone: 'America/Los_Angeles',
      countryCode: 'US',
    },
  });

  await prisma.tenant.upsert({
    where: { slug: 'heartland-forwarding' },
    update: {},
    create: {
      name: 'Heartland Freight Forwarding Corp.',
      slug: 'heartland-forwarding',
      businessType: BusinessType.FORWARDER,
      status: TenantStatus.ACTIVE,
      currency: 'USD',
      timezone: 'America/Chicago',
      countryCode: 'US',
    },
  });

  const existingCompany = await prisma.company.findFirst({
    where: { tenantId: courierTenant.id, isPrimary: true },
  });

  const company =
    existingCompany ??
    (await prisma.company.create({
      data: {
        tenantId: courierTenant.id,
        name: 'MetroExpress Courier Inc.',
        legalName: 'MetroExpress Courier USA Incorporated',
        taxId: '84-2910482',
        email: 'operations@metroexpress.us',
        phone: '+1 (212) 555-0140',
        addressLine1: '450 West 33rd Street, Suite 400',
        city: 'New York',
        state: 'New York',
        postalCode: '10001',
        countryCode: 'US',
        isPrimary: true,
      },
    }));

  const branch = await prisma.branch.upsert({
    where: {
      tenantId_code: {
        tenantId: courierTenant.id,
        code: 'NYC-MID-01',
      },
    },
    update: {},
    create: {
      tenantId: courierTenant.id,
      companyId: company.id,
      code: 'NYC-MID-01',
      name: 'Newark & NYC Metro Operations Branch',
      addressLine1: '450 West 33rd Street, Suite 400',
      city: 'New York',
      state: 'New York',
      postalCode: '10001',
      phone: '+1 (212) 555-0140',
      isActive: true,
    },
  });

  const hub = await prisma.hub.upsert({
    where: {
      tenantId_code: {
        tenantId: courierTenant.id,
        code: 'HUB-EWR-EAST',
      },
    },
    update: {},
    create: {
      tenantId: courierTenant.id,
      branchId: branch.id,
      code: 'HUB-EWR-EAST',
      name: 'Newark East Coast Sorting Hub',
      hubType: HubType.SORTING_CENTER,
      addressLine1: '1200 Port Newark Blvd, Bldg 14',
      city: 'Newark',
      state: 'New Jersey',
      postalCode: '07114',
      isActive: true,
    },
  });

  const adminRole = await prisma.role.upsert({
    where: {
      tenantId_code: {
        tenantId: courierTenant.id,
        code: 'COMPANY_ADMIN',
      },
    },
    update: { isActive: true },
    create: {
      tenantId: courierTenant.id,
      code: 'COMPANY_ADMIN',
      name: 'Company Administrator',
      description: 'Full administrative access within tenant scope',
      isSystem: true,
      isActive: true,
    },
  });

  const dispatcherRole = await prisma.role.upsert({
    where: {
      tenantId_code: {
        tenantId: courierTenant.id,
        code: 'OPS_DISPATCHER',
      },
    },
    update: { isActive: true },
    create: {
      tenantId: courierTenant.id,
      code: 'OPS_DISPATCHER',
      name: 'Operations Dispatcher',
      description: 'Hub dispatch, shipment assignment, and tracking operations',
      isSystem: true,
      isActive: true,
    },
  });

  const agentRole = await prisma.role.upsert({
    where: {
      tenantId_code: {
        tenantId: courierTenant.id,
        code: 'DELIVERY_AGENT',
      },
    },
    update: { isActive: true },
    create: {
      tenantId: courierTenant.id,
      code: 'DELIVERY_AGENT',
      name: 'Delivery Agent',
      description: 'Last-mile pickup and delivery execution',
      isSystem: true,
      isActive: true,
    },
  });

  for (const perm of allPermissions) {
    await prisma.rolePermission.upsert({
      where: {
        roleId_permissionId: {
          roleId: adminRole.id,
          permissionId: perm.id,
        },
      },
      update: {},
      create: { roleId: adminRole.id, permissionId: perm.id },
    });
  }

  const dispatcherPermCodes = [
    'shipments:view',
    'shipments:create',
    'shipments:update',
    'shipments:assign',
    'hubs:view',
    'branches:view',
    'zones:view',
  ];
  for (const perm of allPermissions.filter((p) => dispatcherPermCodes.includes(p.code))) {
    await prisma.rolePermission.upsert({
      where: {
        roleId_permissionId: {
          roleId: dispatcherRole.id,
          permissionId: perm.id,
        },
      },
      update: {},
      create: { roleId: dispatcherRole.id, permissionId: perm.id },
    });
  }

  const devPasswordHash = await bcrypt.hash('Password123!', 10);

  const adminUser = await prisma.user.upsert({
    where: {
      tenantId_email: {
        tenantId: courierTenant.id,
        email: 'admin@metroexpress.us',
      },
    },
    update: {
      employeeId: 'MET-0001',
      passwordHash: devPasswordHash,
      emailVerifiedAt: new Date(),
      status: UserStatus.ACTIVE,
    },
    create: {
      tenantId: courierTenant.id,
      employeeId: 'MET-0001',
      email: 'admin@metroexpress.us',
      passwordHash: devPasswordHash,
      firstName: 'Jordan',
      lastName: 'Hayes',
      phone: '+1 (212) 555-0141',
      status: UserStatus.ACTIVE,
      emailVerifiedAt: new Date(),
    },
  });

  const opsUser = await prisma.user.upsert({
    where: {
      tenantId_email: {
        tenantId: courierTenant.id,
        email: 'ops@metroexpress.us',
      },
    },
    update: {
      employeeId: 'MET-0002',
      parentUserId: adminUser.id,
      passwordHash: devPasswordHash,
      emailVerifiedAt: new Date(),
      status: UserStatus.ACTIVE,
    },
    create: {
      tenantId: courierTenant.id,
      parentUserId: adminUser.id,
      employeeId: 'MET-0002',
      email: 'ops@metroexpress.us',
      passwordHash: devPasswordHash,
      firstName: 'Claire',
      lastName: 'Bennett',
      phone: '+1 (212) 555-0142',
      status: UserStatus.ACTIVE,
      emailVerifiedAt: new Date(),
    },
  });

  const existingAdminAssign = await prisma.userRoleAssignment.findFirst({
    where: { tenantId: courierTenant.id, userId: adminUser.id, roleId: adminRole.id },
  });
  if (!existingAdminAssign) {
    await prisma.userRoleAssignment.create({
      data: {
        tenantId: courierTenant.id,
        userId: adminUser.id,
        roleId: adminRole.id,
        branchId: branch.id,
      },
    });
  }

  const existingOpsAssign = await prisma.userRoleAssignment.findFirst({
    where: { tenantId: courierTenant.id, userId: opsUser.id, roleId: dispatcherRole.id },
  });
  if (!existingOpsAssign) {
    await prisma.userRoleAssignment.create({
      data: {
        tenantId: courierTenant.id,
        userId: opsUser.id,
        roleId: dispatcherRole.id,
        branchId: branch.id,
      },
    });
  }

  await prisma.userLocationAssignment.upsert({
    where: {
      tenantId_userId_locationType_locationId: {
        tenantId: courierTenant.id,
        userId: opsUser.id,
        locationType: LocationType.HUB,
        locationId: hub.id,
      },
    },
    update: {},
    create: {
      tenantId: courierTenant.id,
      userId: opsUser.id,
      locationType: LocationType.HUB,
      locationId: hub.id,
      locationName: hub.name,
    },
  });

  // Broker role for Pacific Port Customs Brokerage (scoped to brokerage operations, not tenant admin)
  const brokerRole = await prisma.role.upsert({
    where: {
      tenantId_code: {
        tenantId: brokerTenant.id,
        code: 'LOGISTICS_BROKER',
      },
    },
    update: { isActive: true, name: 'Customs & Freight Broker' },
    create: {
      tenantId: brokerTenant.id,
      code: 'LOGISTICS_BROKER',
      name: 'Customs & Freight Broker',
      description: 'Brokerage bookings, shipments, customers, pricing, and billing access',
      isSystem: true,
      isActive: true,
    },
  });

  const brokerPermCodes = new Set([
    'bookings:view',
    'bookings:create',
    'bookings:update',
    'shipments:view',
    'shipments:create',
    'shipments:update',
    'customers:view',
    'customers:create',
    'pricing:view',
    'billing:view',
    'reports:view',
    'support:view',
    'support:create',
  ]);

  await prisma.rolePermission.deleteMany({ where: { roleId: brokerRole.id } });
  for (const perm of allPermissions.filter((p) => brokerPermCodes.has(p.code))) {
    await prisma.rolePermission.create({
      data: { roleId: brokerRole.id, permissionId: perm.id },
    });
  }

  const brokerUser = await prisma.user.upsert({
    where: {
      tenantId_email: {
        tenantId: brokerTenant.id,
        email: 'broker@pacificport.us',
      },
    },
    update: {
      employeeId: 'PAC-0001',
      passwordHash: devPasswordHash,
      emailVerifiedAt: new Date(),
      status: UserStatus.ACTIVE,
    },
    create: {
      tenantId: brokerTenant.id,
      employeeId: 'PAC-0001',
      email: 'broker@pacificport.us',
      passwordHash: devPasswordHash,
      firstName: 'Marcus',
      lastName: 'Vance',
      phone: '+1 (310) 555-0188',
      status: UserStatus.ACTIVE,
      emailVerifiedAt: new Date(),
    },
  });

  // Ensure brokerUser only holds LOGISTICS_BROKER (remove any previous COMPANY_ADMIN assignment)
  await prisma.userRoleAssignment.deleteMany({
    where: { tenantId: brokerTenant.id, userId: brokerUser.id },
  });
  await prisma.userRoleAssignment.create({
    data: {
      tenantId: brokerTenant.id,
      userId: brokerUser.id,
      roleId: brokerRole.id,
    },
  });

  // Seed broker-specific shipment so broker dashboard shows real tenant-isolated data
  const brokerShipment =
    (await prisma.shipment.findFirst({
      where: { tenantId: brokerTenant.id, trackingNumber: 'PPB-US-2026-000101' },
    })) ??
    (await prisma.shipment.create({
      data: {
        tenantId: brokerTenant.id,
        shipmentRef: 'SHP-PPB-000101',
        trackingNumber: 'PPB-US-2026-000101',
        businessType: BusinessType.BROKER,
        shipmentType: 'BROKERED',
        status: ShipmentStatus.IN_TRANSIT,
        selectedService: 'FREIGHT',
        paymentType: 'CREDIT',
        freightFeeUsd: 1250,
        customerName: 'Pacific Industrial Imports LLC',
        senderName: 'Port of Los Angeles Terminal 300',
        senderPhone: '+1 (310) 555-0101',
        pickupAddress: '300 Navy Way, Terminal Island',
        originCity: 'Los Angeles',
        originState: 'California',
        originPostalCode: '90731',
        receiverName: 'Inland Empire Distribution Center',
        receiverPhone: '+1 (909) 555-0202',
        destinationAddress: '4820 Wineville Ave, Bldg B',
        destinationCity: 'Ontario',
        destinationState: 'California',
        destinationPostalCode: '91761',
        parcelDescription: 'CBP Cleared Machinery Crates',
        weightLbs: 925,
        packageQuantity: 4,
      },
    }));
  await ensureShipmentTimelineEvents(brokerShipment);

  // Phase 3: Tenant Branding, Subscription, Operational Settings, Warehouse & Sample Shipments
  await prisma.tenantBranding.upsert({
    where: { tenantId: courierTenant.id },
    update: {},
    create: {
      tenantId: courierTenant.id,
      displayName: 'MetroExpress Courier Inc.',
      primaryColor: '#0a1628',
      accentColor: '#2563eb',
      supportEmail: 'support@metroexpress.us',
      supportPhone: '+1 (212) 555-0140',
      trackingFooterText: 'MetroExpress Courier USA · Nationwide Express',
    },
  });

  await prisma.tenantSubscription.upsert({
    where: { tenantId: courierTenant.id },
    update: {},
    create: {
      tenantId: courierTenant.id,
      planName: 'Growth Enterprise',
      status: SubscriptionStatus.ACTIVE,
      billingInterval: BillingInterval.MONTHLY,
      monthlyShipmentLimit: 100000,
      maxBranches: 15,
      maxUsers: 150,
    },
  });

  await prisma.tenantSubscription.upsert({
    where: { tenantId: brokerTenant.id },
    update: {},
    create: {
      tenantId: brokerTenant.id,
      planName: 'Starter Network',
      status: SubscriptionStatus.TRIAL,
      billingInterval: BillingInterval.MONTHLY,
      monthlyShipmentLimit: 15000,
      maxBranches: 5,
      maxUsers: 50,
    },
  });

  await prisma.tenantOperationalSetting.upsert({
    where: { tenantId: courierTenant.id },
    update: {},
    create: {
      tenantId: courierTenant.id,
      waybillPrefix: 'MEX-US',
      enableCod: true,
      enableBrokerageWorkflow: false,
      enableForwardingWorkflow: false,
      autoAssignDispatch: true,
      slaTargetHours: 48,
    },
  });

  await prisma.warehouse.upsert({
    where: { tenantId_code: { tenantId: courierTenant.id, code: 'WH-EWR-01' } },
    update: {},
    create: {
      tenantId: courierTenant.id,
      branchId: branch.id,
      code: 'WH-EWR-01',
      name: 'Newark Fulfillment & Cross-Dock Warehouse',
      addressLine1: '1200 Port Newark Blvd, Bldg 14',
      city: 'Newark',
      state: 'New Jersey',
      postalCode: '07114',
      capacitySqft: 28000,
      isActive: true,
    },
  });

  const sampleShipments = [
    {
      trackingNumber: 'MEX-US-2026-1001',
      status: ShipmentStatus.PENDING_PICKUP,
      originCity: 'New York',
      originState: 'New York',
      destinationCity: 'Brooklyn',
      destinationState: 'New York',
      codAmountUsd: 145,
    },
    {
      trackingNumber: 'MEX-US-2026-1002',
      status: ShipmentStatus.IN_TRANSIT,
      originCity: 'Newark',
      originState: 'New Jersey',
      destinationCity: 'Chicago',
      destinationState: 'Illinois',
      codAmountUsd: 320,
    },
    {
      trackingNumber: 'MEX-US-2026-1003',
      status: ShipmentStatus.OUT_FOR_DELIVERY,
      originCity: 'Jersey City',
      originState: 'New Jersey',
      destinationCity: 'Philadelphia',
      destinationState: 'Pennsylvania',
      codAmountUsd: 89,
    },
    {
      trackingNumber: 'MEX-US-2026-1004',
      status: ShipmentStatus.DELIVERED,
      originCity: 'New York',
      originState: 'New York',
      destinationCity: 'Los Angeles',
      destinationState: 'California',
      codAmountUsd: 540,
    },
    {
      trackingNumber: 'MEX-US-2026-1005',
      status: ShipmentStatus.DELIVERED,
      originCity: 'Newark',
      originState: 'New Jersey',
      destinationCity: 'Boston',
      destinationState: 'Massachusetts',
      codAmountUsd: 120,
    },
    {
      trackingNumber: 'MEX-US-2026-1006',
      status: ShipmentStatus.FAILED_DELIVERY,
      originCity: 'Chicago',
      originState: 'Illinois',
      destinationCity: 'Dallas',
      destinationState: 'Texas',
      codAmountUsd: 210,
    },
    {
      trackingNumber: 'MEX-US-2026-1007',
      status: ShipmentStatus.RTO,
      originCity: 'Atlanta',
      originState: 'Georgia',
      destinationCity: 'Miami',
      destinationState: 'Florida',
      codAmountUsd: 175,
    },
  ];

  for (const s of sampleShipments) {
    const shipment = await prisma.shipment.upsert({
      where: {
        tenantId_trackingNumber: { tenantId: courierTenant.id, trackingNumber: s.trackingNumber },
      },
      update: {
        originState: s.originState,
        destinationState: s.destinationState,
      },
      create: {
        tenantId: courierTenant.id,
        trackingNumber: s.trackingNumber,
        businessType: BusinessType.COURIER,
        status: s.status,
        originCity: s.originCity,
        originState: s.originState,
        destinationCity: s.destinationCity,
        destinationState: s.destinationState,
        codAmountUsd: s.codAmountUsd,
      },
    });
    await ensureShipmentTimelineEvents(shipment);
  }

  // Platform Super Admin Tenant & User
  const platformTenant = await prisma.tenant.upsert({
    where: { slug: 'axleway-platform' },
    update: {},
    create: {
      name: 'Axleway Platform Operations',
      slug: 'axleway-platform',
      businessType: BusinessType.COURIER,
      status: TenantStatus.ACTIVE,
      currency: 'USD',
      timezone: 'America/New_York',
      countryCode: 'US',
    },
  });

  const superAdminUser = await prisma.user.upsert({
    where: {
      tenantId_email: {
        tenantId: platformTenant.id,
        email: 'superadmin@axleway.us',
      },
    },
    update: {
      employeeId: 'AXL-0001',
      passwordHash: devPasswordHash,
      isPlatformAdmin: true,
      emailVerifiedAt: new Date(),
      status: UserStatus.ACTIVE,
    },
    create: {
      tenantId: platformTenant.id,
      employeeId: 'AXL-0001',
      email: 'superadmin@axleway.us',
      passwordHash: devPasswordHash,
      firstName: 'Platform',
      lastName: 'SuperAdmin',
      status: UserStatus.ACTIVE,
      isPlatformAdmin: true,
      emailVerifiedAt: new Date(),
    },
  });

  const existingPlatformLog = await prisma.platformActivity.findFirst({
    where: { action: 'PLATFORM_SEEDED' },
  });
  if (!existingPlatformLog) {
    await prisma.platformActivity.create({
      data: {
        actorUserId: superAdminUser.id,
        targetTenantId: courierTenant.id,
        action: 'PLATFORM_SEEDED',
        summary: 'Initialized Axleway SaaS platform and reference US tenants',
      },
    });
  }

  // Phase 6: Delivery Agent User, Permissions & Reference US Agents
  const agentPermCodes = [
    'shipments:view',
    'pickups:view',
    'pickups:update',
    'deliveries:view',
    'deliveries:update',
    'agents:view',
  ];
  for (const perm of allPermissions.filter((p) => agentPermCodes.includes(p.code))) {
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: agentRole.id, permissionId: perm.id } },
      update: {},
      create: { roleId: agentRole.id, permissionId: perm.id },
    });
  }

  const agentUser = await prisma.user.upsert({
    where: { tenantId_email: { tenantId: courierTenant.id, email: 'agent1@metroexpress.us' } },
    update: {
      employeeId: 'MET-0003',
      parentUserId: opsUser.id,
      passwordHash: devPasswordHash,
      emailVerifiedAt: new Date(),
      status: UserStatus.ACTIVE,
    },
    create: {
      tenantId: courierTenant.id,
      parentUserId: opsUser.id,
      employeeId: 'MET-0003',
      email: 'agent1@metroexpress.us',
      passwordHash: devPasswordHash,
      firstName: 'Devon',
      lastName: 'Brooks',
      phone: '+1 (201) 555-0112',
      status: UserStatus.ACTIVE,
      emailVerifiedAt: new Date(),
    },
  });

  const existingAgentAssign = await prisma.userRoleAssignment.findFirst({
    where: { tenantId: courierTenant.id, userId: agentUser.id, roleId: agentRole.id },
  });
  if (!existingAgentAssign) {
    await prisma.userRoleAssignment.create({
      data: {
        tenantId: courierTenant.id,
        userId: agentUser.id,
        roleId: agentRole.id,
        branchId: branch.id,
      },
    });
  }

  await prisma.deliveryAgent.upsert({
    where: { tenantId_agentCode: { tenantId: courierTenant.id, agentCode: 'AGT-NYC-001' } },
    update: { userId: agentUser.id },
    create: {
      tenantId: courierTenant.id,
      userId: agentUser.id,
      agentCode: 'AGT-NYC-001',
      fullName: 'Devon Brooks',
      phone: '+1 (201) 555-0112',
      email: 'agent1@metroexpress.us',
      hubId: hub.id,
      zoneName: 'Newark / Jersey City',
      vehicleType: 'Sprinter Van',
      isActive: true,
    },
  });

  await prisma.deliveryAgent.upsert({
    where: { tenantId_agentCode: { tenantId: courierTenant.id, agentCode: 'AGT-NYC-002' } },
    update: {},
    create: {
      tenantId: courierTenant.id,
      agentCode: 'AGT-NYC-002',
      fullName: 'Elena Vance',
      phone: '+1 (212) 555-0194',
      email: 'elena.vance@metroexpress.us',
      hubId: hub.id,
      zoneName: 'Manhattan / Brooklyn',
      vehicleType: 'Box Truck',
      isActive: true,
    },
  });

  // Phase 7: Hub coordinates, Chicago Gateway Hub, Delivery Zones, Routes & Fleet
  await prisma.hub.update({
    where: { id: hub.id },
    data: {
      phone: '+1 (973) 555-0101',
      email: 'newark.hub@metroexpress.us',
      capacityParcels: 25000,
      latitude: 40.6895,
      longitude: -74.1745,
    },
  });

  const chicagoHub = await prisma.hub.upsert({
    where: { tenantId_code: { tenantId: courierTenant.id, code: 'HUB-ORD-GATEWAY' } },
    update: { latitude: 41.8781, longitude: -87.6298 },
    create: {
      tenantId: courierTenant.id,
      branchId: branch.id,
      code: 'HUB-ORD-GATEWAY',
      name: 'Chicago Midwest Gateway Hub',
      hubType: HubType.GATEWAY,
      addressLine1: '2400 South Cicero Ave',
      city: 'Chicago',
      state: 'Illinois',
      postalCode: '60650',
      phone: '+1 (312) 555-0202',
      capacityParcels: 18000,
      latitude: 41.8781,
      longitude: -87.6298,
      isActive: true,
    },
  });

  await prisma.deliveryZone.upsert({
    where: { tenantId_code: { tenantId: courierTenant.id, code: 'ZONE-NYC-METRO' } },
    update: {},
    create: {
      tenantId: courierTenant.id,
      hubId: hub.id,
      code: 'ZONE-NYC-METRO',
      name: 'NYC & Newark Metro Zone',
      postalCodes: ['10001', '10018', '11201', '07114', '07302'],
      supportedServices: ['STANDARD', 'EXPRESS', 'SAME_DAY'],
      assignedAgentIds: [],
      isActive: true,
    },
  });

  await prisma.deliveryZone.upsert({
    where: { tenantId_code: { tenantId: courierTenant.id, code: 'ZONE-CHI-METRO' } },
    update: {},
    create: {
      tenantId: courierTenant.id,
      hubId: chicagoHub.id,
      code: 'ZONE-CHI-METRO',
      name: 'Greater Chicago & O\'Hare Zone',
      postalCodes: ['60601', '60650', '60666'],
      supportedServices: ['STANDARD', 'EXPRESS', 'FREIGHT'],
      assignedAgentIds: [],
      isActive: true,
    },
  });

  const ewrOrdRoute = await prisma.hubRoute.upsert({
    where: { tenantId_code: { tenantId: courierTenant.id, code: 'RTE-EWR-ORD' } },
    update: {},
    create: {
      tenantId: courierTenant.id,
      code: 'RTE-EWR-ORD',
      name: 'Newark East → Chicago Midwest Linehaul',
      originHubId: hub.id,
      destinationHubId: chicagoHub.id,
      transitHours: 16,
      distanceMiles: 790,
      transportMode: 'LINEHAUL_TRUCK',
      isActive: true,
    },
  });

  await prisma.fleetVehicle.upsert({
    where: {
      tenantId_registrationNumber: { tenantId: courierTenant.id, registrationNumber: 'NJ-4821-US' },
    },
    update: {},
    create: {
      tenantId: courierTenant.id,
      registrationNumber: 'NJ-4821-US',
      vehicleType: '26ft Box Truck',
      capacityLbs: 10000,
      availability: 'ASSIGNED',
      maintenanceStatus: 'OK',
      assignedDriverName: 'Robert Miller',
      assignedDriverPhone: '+1 (973) 555-0899',
      assignedRouteId: ewrOrdRoute.id,
    },
  });

  await prisma.fleetVehicle.upsert({
    where: {
      tenantId_registrationNumber: { tenantId: courierTenant.id, registrationNumber: 'NY-9012-US' },
    },
    update: {},
    create: {
      tenantId: courierTenant.id,
      registrationNumber: 'NY-9012-US',
      vehicleType: 'Sprinter Cargo Van',
      capacityLbs: 3500,
      availability: 'AVAILABLE',
      maintenanceStatus: 'OK',
    },
  });

  console.log('Phase 7 seed completed successfully.');

  // Phase 8: Customers, Pricing Rate Cards, Additional Charges & Subscription Plans
  const custManhattan = await prisma.customer.upsert({
    where: { tenantId_customerCode: { tenantId: courierTenant.id, customerCode: 'CUST-US-001' } },
    update: {},
    create: {
      tenantId: courierTenant.id,
      customerCode: 'CUST-US-001',
      name: 'Manhattan Retail Group LLC',
      legalName: 'Manhattan Retail Group LLC',
      customerType: 'BUSINESS',
      status: 'ACTIVE',
      contactName: 'Claire Bennett',
      email: 'logistics@manhattanretail.us',
      phone: '+1 (212) 555-0234',
      taxId: '47-8123390',
    },
  });

  await prisma.customerAddress.upsert({
    where: { id: '11111111-1111-4111-8111-111111110001' },
    update: {},
    create: {
      id: '11111111-1111-4111-8111-111111110001',
      tenantId: courierTenant.id,
      customerId: custManhattan.id,
      label: 'Manhattan Flagship Fulfillment',
      addressLine1: '520 West 27th Street',
      city: 'New York',
      state: 'New York',
      postalCode: '10001',
      isDefault: true,
    },
  });

  await prisma.customer.upsert({
    where: { tenantId_customerCode: { tenantId: courierTenant.id, customerCode: 'CUST-US-002' } },
    update: {},
    create: {
      tenantId: courierTenant.id,
      customerCode: 'CUST-US-002',
      name: 'Midwest Supply & Traders Inc.',
      legalName: 'Midwest Supply & Traders Incorporated',
      customerType: 'BUSINESS',
      status: 'ACTIVE',
      contactName: 'David Chen',
      email: 'dispatch@midwestsupply.us',
      phone: '+1 (312) 555-0678',
      taxId: '36-4412200',
    },
  });

  await prisma.pricingRateCard.upsert({
    where: {
      tenantId_code_version: {
        tenantId: courierTenant.id,
        code: 'RC-STD-US',
        version: 1,
      },
    },
    update: {},
    create: {
      tenantId: courierTenant.id,
      code: 'RC-STD-US',
      name: 'US Ground Standard Courier Rate Card',
      version: 1,
      serviceType: 'STANDARD',
      baseRateUsd: 9.5,
      perLbRateUsd: 1.25,
      minWeightLbs: 1,
      taxRatePercent: 8.25,
      effectiveFrom: new Date('2026-01-01T00:00:00Z'),
      isActive: true,
    },
  });

  await prisma.pricingRateCard.upsert({
    where: {
      tenantId_code_version: {
        tenantId: courierTenant.id,
        code: 'RC-EXP-US',
        version: 1,
      },
    },
    update: {},
    create: {
      tenantId: courierTenant.id,
      code: 'RC-EXP-US',
      name: 'US Express Priority Air Rate Card',
      version: 1,
      serviceType: 'EXPRESS',
      baseRateUsd: 19.5,
      perLbRateUsd: 2.5,
      minWeightLbs: 1,
      taxRatePercent: 8.25,
      effectiveFrom: new Date('2026-01-01T00:00:00Z'),
      isActive: true,
    },
  });

  await prisma.pricingAdditionalCharge.upsert({
    where: { tenantId_code: { tenantId: courierTenant.id, code: 'CHG-HANDLING' } },
    update: {},
    create: {
      tenantId: courierTenant.id,
      code: 'CHG-HANDLING',
      name: 'Standard Parcel Handling Fee',
      chargeType: 'FIXED',
      amountUsd: 3.5,
      isActive: true,
    },
  });

  await prisma.pricingAdditionalCharge.upsert({
    where: { tenantId_code: { tenantId: courierTenant.id, code: 'CHG-COD-FEE' } },
    update: {},
    create: {
      tenantId: courierTenant.id,
      code: 'CHG-COD-FEE',
      name: 'Cash on Delivery Remittance Fee (2.5%)',
      chargeType: 'PERCENT_OF_FREIGHT',
      amountUsd: 2.5,
      isActive: true,
    },
  });

  await prisma.subscriptionPlan.upsert({
    where: { code: 'STARTER' },
    update: {},
    create: {
      code: 'STARTER',
      name: 'Starter Courier (Demo Plan)',
      monthlyPriceUsd: 79,
      annualPriceUsd: 790,
      trialDays: 14,
      maxUsers: 15,
      maxBranches: 3,
      monthlyShipmentLimit: 5000,
      features: ['Shipment & Booking Management', 'Public Tracking', 'COD Ledger'],
      isActive: true,
    },
  });

  await prisma.subscriptionPlan.upsert({
    where: { code: 'GROWTH' },
    update: {},
    create: {
      code: 'GROWTH',
      name: 'Growth Logistics (Demo Plan)',
      monthlyPriceUsd: 249,
      annualPriceUsd: 2490,
      trialDays: 14,
      maxUsers: 75,
      maxBranches: 15,
      monthlyShipmentLimit: 35000,
      features: [
        'All Starter features',
        'Hub Transfers & Fleet',
        'Bulk CSV Import',
        'API Webhooks',
      ],
      isActive: true,
    },
  });

  await prisma.subscriptionPlan.upsert({
    where: { code: 'ENTERPRISE' },
    update: {},
    create: {
      code: 'ENTERPRISE',
      name: 'Enterprise Network (Demo Plan)',
      monthlyPriceUsd: 699,
      annualPriceUsd: 6990,
      trialDays: 30,
      maxUsers: 500,
      maxBranches: 100,
      monthlyShipmentLimit: 500000,
      features: [
        'Unlimited Rate Cards',
        'Dedicated SLA & Custom Branding',
        'RLS Multi-Branch Isolation',
      ],
      isActive: true,
    },
  });

  console.log('Phase 8 seed completed successfully.');

  // Phase 9: Default Notification Templates for all lifecycle & account events
  const defaultTemplates = [
    {
      code: 'ACCOUNT_INVITATION',
      name: 'Account Invitation Email',
      event: 'ACCOUNT_INVITATION',
      channel: 'EMAIL' as const,
      subject: 'You are invited to {{companyName}} Logistics Platform',
      bodyTemplate:
        'Hello {{firstName}}, you have been invited to join {{companyName}}. Activate your account at {{actionUrl}}.',
    },
    {
      code: 'PASSWORD_RECOVERY',
      name: 'Password Recovery Email',
      event: 'PASSWORD_RECOVERY',
      channel: 'EMAIL' as const,
      subject: 'Reset your password',
      bodyTemplate: 'Hello {{firstName}}, reset your password using this link: {{actionUrl}}.',
    },
    {
      code: 'SHIPMENT_CREATED',
      name: 'Shipment Created Confirmation',
      event: 'SHIPMENT_CREATED',
      channel: 'EMAIL' as const,
      subject: 'Shipment {{trackingNumber}} created',
      bodyTemplate:
        'Your shipment {{trackingNumber}} to {{destinationCity}} has been booked and is awaiting pickup.',
    },
    {
      code: 'PICKUP_CONFIRMED',
      name: 'Pickup Confirmed SMS',
      event: 'PICKUP_CONFIRMED',
      channel: 'SMS' as const,
      subject: null,
      bodyTemplate: 'Shipment {{trackingNumber}} has been picked up by our courier.',
    },
    {
      code: 'DISPATCHED',
      name: 'Dispatched Update',
      event: 'DISPATCHED',
      channel: 'EMAIL' as const,
      subject: 'Shipment {{trackingNumber}} dispatched',
      bodyTemplate: 'Your shipment {{trackingNumber}} has been dispatched from origin facility.',
    },
    {
      code: 'IN_TRANSIT',
      name: 'In-Transit Update',
      event: 'IN_TRANSIT',
      channel: 'WHATSAPP' as const,
      subject: null,
      bodyTemplate:
        'Update: Shipment {{trackingNumber}} is now in transit toward {{destinationCity}}.',
    },
    {
      code: 'OUT_FOR_DELIVERY',
      name: 'Out for Delivery SMS',
      event: 'OUT_FOR_DELIVERY',
      channel: 'SMS' as const,
      subject: null,
      bodyTemplate: 'Good news! Shipment {{trackingNumber}} is out for delivery today.',
    },
    {
      code: 'DELIVERED',
      name: 'Delivered Confirmation',
      event: 'DELIVERED',
      channel: 'EMAIL' as const,
      subject: 'Shipment {{trackingNumber}} delivered',
      bodyTemplate: 'Shipment {{trackingNumber}} has been delivered to {{receiverName}}.',
    },
    {
      code: 'DELIVERY_FAILED',
      name: 'Delivery Failed Alert',
      event: 'DELIVERY_FAILED',
      channel: 'SMS' as const,
      subject: null,
      bodyTemplate:
        'Delivery attempt for {{trackingNumber}} was unsuccessful: {{reason}}. We will reschedule.',
    },
    {
      code: 'SUBSCRIPTION_EVENT',
      name: 'Subscription Billing Update',
      event: 'SUBSCRIPTION_EVENT',
      channel: 'EMAIL' as const,
      subject: 'Subscription update for {{companyName}}',
      bodyTemplate: 'Your subscription plan {{planName}} status is now {{status}}.',
    },
  ];

  for (const tpl of defaultTemplates) {
    await prisma.notificationTemplate.upsert({
      where: {
        tenantId_code_channel: {
          tenantId: courierTenant.id,
          code: tpl.code,
          channel: tpl.channel,
        },
      },
      update: {},
      create: {
        tenantId: courierTenant.id,
        code: tpl.code,
        name: tpl.name,
        event: tpl.event,
        channel: tpl.channel,
        subject: tpl.subject,
        bodyTemplate: tpl.bodyTemplate,
        isActive: true,
      },
    });
  }

  console.log('Phase 9 seed completed successfully.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
