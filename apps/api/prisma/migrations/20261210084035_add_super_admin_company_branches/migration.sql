-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('TRIAL', 'ACTIVE', 'PAST_DUE', 'CANCELLED');

-- CreateEnum
CREATE TYPE "BillingInterval" AS ENUM ('MONTHLY', 'ANNUAL');

-- CreateEnum
CREATE TYPE "ShipmentStatus" AS ENUM ('PENDING_PICKUP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED_DELIVERY', 'RTO');

-- AlterTable
ALTER TABLE "branches" ADD COLUMN     "allow_cod" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "allow_pickup" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "email" VARCHAR(160),
ADD COLUMN     "manager_name" VARCHAR(120),
ADD COLUMN     "operating_hours" VARCHAR(120);

-- CreateTable
CREATE TABLE "tenant_brandings" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "display_name" VARCHAR(160) NOT NULL,
    "logo_url" VARCHAR(500),
    "primary_color" VARCHAR(20) NOT NULL DEFAULT '#0a1628',
    "accent_color" VARCHAR(20) NOT NULL DEFAULT '#2563eb',
    "support_email" VARCHAR(160),
    "support_phone" VARCHAR(32),
    "tracking_footer_text" VARCHAR(255),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tenant_brandings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant_subscriptions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "plan_name" VARCHAR(80) NOT NULL DEFAULT 'Starter Network',
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'TRIAL',
    "billing_interval" "BillingInterval" NOT NULL DEFAULT 'MONTHLY',
    "monthly_shipment_limit" INTEGER NOT NULL DEFAULT 15000,
    "max_branches" INTEGER NOT NULL DEFAULT 5,
    "max_users" INTEGER NOT NULL DEFAULT 50,
    "starts_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ends_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tenant_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant_operational_settings" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "waybill_prefix" VARCHAR(20) NOT NULL DEFAULT 'LKF-PH',
    "enable_cod" BOOLEAN NOT NULL DEFAULT true,
    "enable_brokerage_workflow" BOOLEAN NOT NULL DEFAULT false,
    "enable_forwarding_workflow" BOOLEAN NOT NULL DEFAULT false,
    "auto_assign_dispatch" BOOLEAN NOT NULL DEFAULT false,
    "sla_target_hours" INTEGER NOT NULL DEFAULT 48,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tenant_operational_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "warehouses" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "branch_id" UUID,
    "code" VARCHAR(32) NOT NULL,
    "name" VARCHAR(140) NOT NULL,
    "address_line1" VARCHAR(240) NOT NULL,
    "city" VARCHAR(100) NOT NULL,
    "province" VARCHAR(100) NOT NULL,
    "postal_code" VARCHAR(10) NOT NULL,
    "capacity_sqm" INTEGER,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "warehouses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shipments" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "tracking_number" VARCHAR(64) NOT NULL,
    "business_type" "BusinessType" NOT NULL DEFAULT 'COURIER',
    "status" "ShipmentStatus" NOT NULL DEFAULT 'PENDING_PICKUP',
    "origin_city" VARCHAR(100) NOT NULL,
    "destination_city" VARCHAR(100) NOT NULL,
    "cod_amount_php" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shipments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_activities" (
    "id" UUID NOT NULL,
    "actor_user_id" UUID,
    "target_tenant_id" UUID,
    "action" VARCHAR(100) NOT NULL,
    "summary" VARCHAR(255) NOT NULL,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_activities_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tenant_brandings_tenant_id_key" ON "tenant_brandings"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "tenant_subscriptions_tenant_id_key" ON "tenant_subscriptions"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "tenant_operational_settings_tenant_id_key" ON "tenant_operational_settings"("tenant_id");

-- CreateIndex
CREATE INDEX "warehouses_tenant_id_is_active_idx" ON "warehouses"("tenant_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "warehouses_tenant_id_code_key" ON "warehouses"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "shipments_tenant_id_status_idx" ON "shipments"("tenant_id", "status");

-- CreateIndex
CREATE INDEX "shipments_tenant_id_created_at_idx" ON "shipments"("tenant_id", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "shipments_tenant_id_tracking_number_key" ON "shipments"("tenant_id", "tracking_number");

-- CreateIndex
CREATE INDEX "platform_activities_created_at_idx" ON "platform_activities"("created_at" DESC);

-- CreateIndex
CREATE INDEX "platform_activities_target_tenant_id_created_at_idx" ON "platform_activities"("target_tenant_id", "created_at" DESC);

-- AddForeignKey
ALTER TABLE "tenant_brandings" ADD CONSTRAINT "tenant_brandings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_subscriptions" ADD CONSTRAINT "tenant_subscriptions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_operational_settings" ADD CONSTRAINT "tenant_operational_settings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warehouses" ADD CONSTRAINT "warehouses_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warehouses" ADD CONSTRAINT "warehouses_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_activities" ADD CONSTRAINT "platform_activities_target_tenant_id_fkey" FOREIGN KEY ("target_tenant_id") REFERENCES "tenants"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Enable PostgreSQL Row-Level Security (RLS) on new tenant-scoped tables
ALTER TABLE "warehouses" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "shipments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tenant_brandings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tenant_subscriptions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tenant_operational_settings" ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_warehouses ON "warehouses"
  USING (COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), tenant_id::text) = tenant_id::text);

CREATE POLICY tenant_isolation_shipments ON "shipments"
  USING (COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), tenant_id::text) = tenant_id::text);

CREATE POLICY tenant_isolation_tenant_brandings ON "tenant_brandings"
  USING (COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), tenant_id::text) = tenant_id::text);

CREATE POLICY tenant_isolation_tenant_subscriptions ON "tenant_subscriptions"
  USING (COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), tenant_id::text) = tenant_id::text);

CREATE POLICY tenant_isolation_tenant_operational_settings ON "tenant_operational_settings"
  USING (COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), tenant_id::text) = tenant_id::text);
