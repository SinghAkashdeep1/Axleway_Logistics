-- CreateEnum
CREATE TYPE "CustomerType" AS ENUM ('INDIVIDUAL', 'BUSINESS');

-- CreateEnum
CREATE TYPE "CustomerStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'CREDIT_HOLD');

-- CreateEnum
CREATE TYPE "ChargeType" AS ENUM ('FIXED', 'PERCENT_OF_FREIGHT');

-- CreateEnum
CREATE TYPE "CodStatus" AS ENUM ('PENDING', 'COLLECTED', 'SETTLED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('DRAFT', 'ISSUED', 'PAID', 'VOID');

-- CreateEnum
CREATE TYPE "PaymentTxStatus" AS ENUM ('PENDING', 'SUCCEEDED', 'FAILED');

-- AlterTable
ALTER TABLE "shipments" ADD COLUMN     "customer_id" UUID,
ADD COLUMN     "pricing_breakdown" JSONB;

-- CreateTable
CREATE TABLE "customers" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "customer_code" VARCHAR(32) NOT NULL,
    "customer_type" "CustomerType" NOT NULL DEFAULT 'BUSINESS',
    "name" VARCHAR(160) NOT NULL,
    "legal_name" VARCHAR(200),
    "tax_id" VARCHAR(64),
    "contact_name" VARCHAR(140) NOT NULL,
    "email" VARCHAR(160),
    "phone" VARCHAR(32) NOT NULL,
    "status" "CustomerStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_addresses" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "label" VARCHAR(64) NOT NULL,
    "address_line1" VARCHAR(240) NOT NULL,
    "city" VARCHAR(100) NOT NULL,
    "province" VARCHAR(100) NOT NULL,
    "postal_code" VARCHAR(10) NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customer_addresses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pricing_rate_cards" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(140) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "service_type" "ServiceLevel" NOT NULL,
    "origin_zone_code" VARCHAR(32),
    "destination_zone_code" VARCHAR(32),
    "base_rate_php" DECIMAL(12,2) NOT NULL,
    "per_kg_rate_php" DECIMAL(12,2) NOT NULL,
    "min_weight_kg" DECIMAL(8,2) NOT NULL DEFAULT 1,
    "tax_rate_percent" DECIMAL(5,2) NOT NULL DEFAULT 12,
    "effective_from" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effective_to" TIMESTAMP(3),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pricing_rate_cards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pricing_additional_charges" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(140) NOT NULL,
    "charge_type" "ChargeType" NOT NULL DEFAULT 'FIXED',
    "amount_php" DECIMAL(12,2) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pricing_additional_charges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cod_settlements" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "settlement_ref" VARCHAR(64) NOT NULL,
    "total_amount_php" DECIMAL(12,2) NOT NULL,
    "record_count" INTEGER NOT NULL,
    "settled_by_id" UUID,
    "settled_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notes" VARCHAR(255),

    CONSTRAINT "cod_settlements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cod_records" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "shipment_id" UUID NOT NULL,
    "cod_amount_php" DECIMAL(12,2) NOT NULL,
    "collected_amount_php" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "status" "CodStatus" NOT NULL DEFAULT 'PENDING',
    "collected_at" TIMESTAMP(3),
    "settled_at" TIMESTAMP(3),
    "settlement_id" UUID,
    "notes" VARCHAR(255),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cod_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shipment_invoices" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "invoice_number" VARCHAR(64) NOT NULL,
    "shipment_id" UUID NOT NULL,
    "customer_id" UUID,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'PHP',
    "subtotal_php" DECIMAL(12,2) NOT NULL,
    "tax_php" DECIMAL(12,2) NOT NULL,
    "total_php" DECIMAL(12,2) NOT NULL,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'ISSUED',
    "issued_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "due_at" TIMESTAMP(3),
    "paid_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shipment_invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_transactions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "invoice_id" UUID NOT NULL,
    "provider" VARCHAR(60) NOT NULL,
    "provider_ref" VARCHAR(120),
    "amount_php" DECIMAL(12,2) NOT NULL,
    "status" "PaymentTxStatus" NOT NULL DEFAULT 'PENDING',
    "idempotency_key" VARCHAR(140),
    "webhook_payload" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscription_plans" (
    "id" UUID NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "monthly_price_php" DECIMAL(12,2) NOT NULL,
    "annual_price_php" DECIMAL(12,2) NOT NULL,
    "monthly_shipment_limit" INTEGER NOT NULL,
    "max_branches" INTEGER NOT NULL,
    "max_users" INTEGER NOT NULL,
    "features" TEXT[],
    "trial_days" INTEGER NOT NULL DEFAULT 14,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subscription_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscription_histories" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "plan_name" VARCHAR(100) NOT NULL,
    "action" VARCHAR(80) NOT NULL,
    "status" VARCHAR(40) NOT NULL,
    "notes" VARCHAR(255),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subscription_histories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscription_invoices" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "invoice_number" VARCHAR(64) NOT NULL,
    "plan_name" VARCHAR(100) NOT NULL,
    "amount_php" DECIMAL(12,2) NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'PHP',
    "status" "InvoiceStatus" NOT NULL DEFAULT 'ISSUED',
    "period_start" TIMESTAMP(3) NOT NULL,
    "period_end" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subscription_invoices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "customers_tenant_id_status_name_idx" ON "customers"("tenant_id", "status", "name");

-- CreateIndex
CREATE UNIQUE INDEX "customers_tenant_id_customer_code_key" ON "customers"("tenant_id", "customer_code");

-- CreateIndex
CREATE INDEX "customer_addresses_tenant_id_customer_id_idx" ON "customer_addresses"("tenant_id", "customer_id");

-- CreateIndex
CREATE INDEX "pricing_rate_cards_tenant_id_service_type_is_active_idx" ON "pricing_rate_cards"("tenant_id", "service_type", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "pricing_rate_cards_tenant_id_code_version_key" ON "pricing_rate_cards"("tenant_id", "code", "version");

-- CreateIndex
CREATE UNIQUE INDEX "pricing_additional_charges_tenant_id_code_key" ON "pricing_additional_charges"("tenant_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "cod_settlements_tenant_id_settlement_ref_key" ON "cod_settlements"("tenant_id", "settlement_ref");

-- CreateIndex
CREATE UNIQUE INDEX "cod_records_shipment_id_key" ON "cod_records"("shipment_id");

-- CreateIndex
CREATE INDEX "cod_records_tenant_id_status_idx" ON "cod_records"("tenant_id", "status");

-- CreateIndex
CREATE INDEX "shipment_invoices_tenant_id_status_issued_at_idx" ON "shipment_invoices"("tenant_id", "status", "issued_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "shipment_invoices_tenant_id_invoice_number_key" ON "shipment_invoices"("tenant_id", "invoice_number");

-- CreateIndex
CREATE UNIQUE INDEX "payment_transactions_idempotency_key_key" ON "payment_transactions"("idempotency_key");

-- CreateIndex
CREATE INDEX "payment_transactions_tenant_id_invoice_id_idx" ON "payment_transactions"("tenant_id", "invoice_id");

-- CreateIndex
CREATE UNIQUE INDEX "subscription_plans_code_key" ON "subscription_plans"("code");

-- CreateIndex
CREATE INDEX "subscription_histories_tenant_id_created_at_idx" ON "subscription_histories"("tenant_id", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "subscription_invoices_invoice_number_key" ON "subscription_invoices"("invoice_number");

-- CreateIndex
CREATE INDEX "subscription_invoices_tenant_id_created_at_idx" ON "subscription_invoices"("tenant_id", "created_at" DESC);

-- AddForeignKey
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customers" ADD CONSTRAINT "customers_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_addresses" ADD CONSTRAINT "customer_addresses_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pricing_rate_cards" ADD CONSTRAINT "pricing_rate_cards_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pricing_additional_charges" ADD CONSTRAINT "pricing_additional_charges_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cod_settlements" ADD CONSTRAINT "cod_settlements_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cod_records" ADD CONSTRAINT "cod_records_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cod_records" ADD CONSTRAINT "cod_records_settlement_id_fkey" FOREIGN KEY ("settlement_id") REFERENCES "cod_settlements"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipment_invoices" ADD CONSTRAINT "shipment_invoices_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipment_invoices" ADD CONSTRAINT "shipment_invoices_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "shipment_invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_histories" ADD CONSTRAINT "subscription_histories_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_invoices" ADD CONSTRAINT "subscription_invoices_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Row-Level Security for Phase 8 tenant-owned tables
ALTER TABLE "customers" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_customers ON "customers"
  USING ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "customer_addresses" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_customer_addresses ON "customer_addresses"
  USING ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "pricing_rate_cards" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_pricing_rate_cards ON "pricing_rate_cards"
  USING ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "pricing_additional_charges" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_pricing_additional_charges ON "pricing_additional_charges"
  USING ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "cod_records" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_cod_records ON "cod_records"
  USING ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "cod_settlements" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_cod_settlements ON "cod_settlements"
  USING ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "shipment_invoices" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_shipment_invoices ON "shipment_invoices"
  USING ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "payment_transactions" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_payment_transactions ON "payment_transactions"
  USING ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);
