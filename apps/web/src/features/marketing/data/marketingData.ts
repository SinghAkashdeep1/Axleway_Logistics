import type { BusinessType } from '@logistics/shared-types';

export interface BusinessModelSpec {
  id: BusinessType;
  label: string;
  tagline: string;
  summary: string;
  workflowSteps: string[];
  keyMetrics: Array<{ label: string; value: string }>;
}

export const BUSINESS_MODELS: BusinessModelSpec[] = [
  {
    id: 'COURIER',
    label: 'Courier Companies',
    tagline: 'High-volume parcel pickup, hub sorting & last-mile COD',
    summary:
      'Built for nationwide parcel networks managing same-day metro, regional linehaul, and coast-to-coast air/ground express with strict COD reconciliation.',
    workflowSteps: [
      'Merchant API / Portal Booking & Waybill Generation',
      'Rider Pickup Manifest & Barcode Scan',
      'Origin Hub Sortation & Linehaul Dispatch',
      'Destination Hub Arrival & Rider Assignment',
      'Last-Mile Delivery, POD Capture & USD COD Remittance',
    ],
    keyMetrics: [
      { label: 'Primary Workflow', value: 'Parcel & Express' },
      { label: 'Settlement', value: 'USD COD & ACH' },
      { label: 'Dispatch Mode', value: 'Zone & Rider Routing' },
    ],
  },
  {
    id: 'BROKER',
    label: 'Logistics Brokers',
    tagline: 'Multi-carrier rate comparison, customs clearance & margin control',
    summary:
      'Coordinate third-party carriers, customs documentation, and client billing from one unified broker workspace with full auditability.',
    workflowSteps: [
      'Client Quote & Conditional Multi-Carrier Booking',
      'Customs & Regulatory Document Checklist',
      'Carrier Handover & Consolidated Milestone Sync',
      'Exception & Demurrage Alerting',
      'Client Invoicing & Carrier Payables Reconciliation',
    ],
    keyMetrics: [
      { label: 'Primary Workflow', value: 'Brokerage & Clearance' },
      { label: 'Booking Type', value: 'Conditional Carrier' },
      { label: 'Financials', value: 'Margin & Pass-Through' },
    ],
  },
  {
    id: 'FORWARDER',
    label: 'Freight Forwarders',
    tagline: 'LCL/FCL ocean, air cargo consolidation & port-to-door tracking',
    summary:
      'Manage container consolidations, master/house bills of lading, port gateway hubs, and inland trucking across domestic and international lanes.',
    workflowSteps: [
      'Shipper Booking, Cargo Dimensions & CBM Calculation',
      'Consolidation & Master/House Waybill Issuance',
      'Port / Airport Gateway Receiving & Manifesting',
      'Customs Release & Inland Linehaul Dispatch',
      'Consignee Delivery & Container Return Tracking',
    ],
    keyMetrics: [
      { label: 'Primary Workflow', value: 'Air & Sea Consolidation' },
      { label: 'Unit Basis', value: 'Cu Ft / Chargeable Lbs' },
      { label: 'Hub Type', value: 'Port & Gateway Hubs' },
    ],
  },
];

export interface ProductModuleSpec {
  id: string;
  title: string;
  category: string;
  summary: string;
  highlights: string[];
}

export const PRODUCT_MODULES: ProductModuleSpec[] = [
  {
    id: 'shipments',
    title: 'Shipment Management',
    category: 'Core Operations',
    summary:
      'Centralized lifecycle engine handling millions of tenant-scoped waybills with cursor pagination, SLA timers, and exception workflows.',
    highlights: [
      'Conditional workflows for Courier, Broker, and Forwarder shipments',
      'Bulk CSV/API manifest ingestion via background BullMQ workers',
      'Automated SLA breach detection and hold/return state machines',
    ],
  },
  {
    id: 'bookings',
    title: 'Booking Management',
    category: 'Core Operations',
    summary:
      'Self-service merchant and shipper booking portals with instant US ZIP/address validation, dimensional weight, and rate calculation.',
    highlights: [
      'Conditional booking forms adapting to parcel, brokerage, or freight',
      'Idempotent booking creation preventing duplicate waybills',
      'Automated waybill and thermal label generation',
    ],
  },
  {
    id: 'tracking',
    title: 'Tracking',
    category: 'Visibility',
    summary:
      'Public and customer-portal tracking timelines backed by verified hub scans and delivery events.',
    highlights: [
      'Branded public waybill lookup with chronological event history',
      'Internal audit-grade scan timestamps and operator attribution',
      'Webhook and notification triggers on milestone transitions',
    ],
  },
  {
    id: 'pickup-delivery',
    title: 'Pickup & Delivery',
    category: 'Last Mile',
    summary:
      'Structured pickup scheduling, rider run-sheets, proof-of-delivery (POD) capture, and failed-attempt re-dispatch.',
    highlights: [
      'Mobile-ready delivery agent task queues',
      'Photo, signature, and recipient relationship POD records',
      'COD collection tracking in USD with branch handover verification',
    ],
  },
  {
    id: 'hub-warehouse',
    title: 'Hub & Warehouse',
    category: 'Network',
    summary:
      'Multi-hub sortation, bag/manifest consolidation, inbound/outbound gate scans, and port gateway staging.',
    highlights: [
      'Regional Northeast, Midwest, South, and West Coast hub hierarchy',
      'Bagging and linehaul manifest reconciliation',
      'Exception quarantine and damaged/short-landed logging',
    ],
  },
  {
    id: 'fleet',
    title: 'Fleet',
    category: 'Network',
    summary:
      'Track company-owned and third-party vehicles, capacity utilization, maintenance schedules, and driver assignments.',
    highlights: [
      'Motorcycle, L300 van, 4W/6W closed van, and prime mover profiles',
      'Trip sheet assignment and payload capacity checks',
      'Compliance document expiry reminders (OR/CR, LTFRB)',
    ],
  },
  {
    id: 'customers',
    title: 'Customer Management',
    category: 'Commercial',
    summary:
      'Manage enterprise shippers, e-commerce merchants, and recurring consignees with contract rate cards and credit limits.',
    highlights: [
      'Merchant-specific pickup addresses and SLA agreements',
      'Customer account hierarchies and sub-user access',
      'Credit hold controls and statement history',
    ],
  },
  {
    id: 'finance-billing',
    title: 'Finance & Billing',
    category: 'Commercial',
    summary:
      'Automated freight rating, USD COD remittance batches, recurring invoicing, and carrier payable reconciliation.',
    highlights: [
      'Zone-based, weight-tier, and CBM pricing matrices',
      'COD batch settlement with deduction for freight fees',
      'Exportable ledger entries and tax-ready billing summaries',
    ],
  },
  {
    id: 'analytics',
    title: 'Analytics',
    category: 'Intelligence',
    summary:
      'Operational KPIs, on-time delivery (OTD) rates, hub dwell time, and regional revenue visibility.',
    highlights: [
      'Lane-level SLA performance across NCR and provincial hubs',
      'Asynchronous large-dataset exports without blocking operations',
      'Executive and branch-level drilldowns',
    ],
  },
  {
    id: 'rbac',
    title: 'Role & Permission Management',
    category: 'Governance',
    summary:
      'Fine-grained, backend-enforced RBAC with branch-scoped role assignments and immutable audit logs.',
    highlights: [
      'System and tenant-customizable roles',
      'Resource:action permission guards on every API endpoint',
      'Full audit trail with correlation IDs and actor attribution',
    ],
  },
];

export interface PricingTier {
  id: string;
  name: string;
  description: string;
  monthlyUsd: number | null;
  annualUsd: number | null;
  usageLimits: string[];
  features: string[];
  highlighted?: boolean;
  ctaLabel: string;
}

export const DEMONSTRATION_PRICING_TIERS: PricingTier[] = [
  {
    id: 'starter',
    name: 'Starter Network',
    description: 'For growing regional couriers launching structured dispatch and tracking.',
    monthlyUsd: 149,
    annualUsd: 125,
    usageLimits: [
      'Up to 15,000 shipments / month (Demo limit)',
      'Up to 3 branches & 2 hubs',
      'Up to 25 operational & agent users',
    ],
    features: [
      'Courier booking & waybill generation',
      'Public shipment tracking page',
      'COD tracking & basic USD billing',
      'Standard RBAC & audit logging',
    ],
    ctaLabel: 'Request Starter Demo',
  },
  {
    id: 'growth',
    name: 'Growth Enterprise',
    description: 'For multi-hub couriers, brokers, and forwarders scaling nationwide.',
    monthlyUsd: 399,
    annualUsd: 339,
    highlighted: true,
    usageLimits: [
      'Up to 100,000 shipments / month (Demo limit)',
      'Up to 15 branches & 10 hubs',
      'Up to 150 operational & agent users',
    ],
    features: [
      'Courier, Broker & Forwarder workflows',
      'Linehaul manifesting & hub sortation',
      'Merchant portal & API webhook integrations',
      'Automated USD COD remittance batches',
    ],
    ctaLabel: 'Request Growth Demo',
  },
  {
    id: 'enterprise',
    name: 'Enterprise Dedicated',
    description: 'Custom high-volume infrastructure for national carriers and 3PL groups.',
    monthlyUsd: null,
    annualUsd: null,
    usageLimits: [
      'Millions of shipments / month (Custom SLA)',
      'Unlimited branches, hubs & fleet units',
      'Unlimited users & custom RBAC policies',
    ],
    features: [
      'Dedicated worker pools & priority queues',
      'Custom ERP / accounting & carrier integrations',
      'Dedicated onboarding & solution architecture',
      '99.9% uptime SLA & priority support',
    ],
    ctaLabel: 'Contact Enterprise Sales',
  },
];

export const FAQ_ITEMS = [
  {
    question: 'Can one tenant run both courier and freight forwarding workflows?',
    answer:
      'Yes. Courier is our primary workflow, and tenants can enable conditional booking and operational workflows for logistics brokerage and freight forwarding without deploying separate systems.',
  },
  {
    question: 'How is multi-tenant data isolation enforced?',
    answer:
      'Every tenant-owned record in PostgreSQL is scoped by tenant_id with indexed foreign keys and backend-enforced authorization guards on every API endpoint.',
  },
  {
    question: 'Is the pricing shown on this website final commercial pricing?',
    answer:
      'No. All prices shown are clearly marked demonstration pricing in USD until final commercial packaging is configured for your organization.',
  },
  {
    question: 'Does the public tracking page display simulated live GPS?',
    answer:
      'No. Public tracking only displays verified shipment records and chronological scan events persisted in the backend tracking system.',
  },
];
