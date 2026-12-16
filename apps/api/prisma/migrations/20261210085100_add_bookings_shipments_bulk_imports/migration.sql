-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('DRAFT', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ShipmentType" AS ENUM ('PARCEL', 'DOCUMENT', 'CARGO_LCL', 'CARGO_FCL', 'BROKERED');

-- CreateEnum
CREATE TYPE "ServiceLevel" AS ENUM ('EXPRESS', 'STANDARD', 'SAME_DAY', 'FREIGHT');

-- CreateEnum
CREATE TYPE "PaymentType" AS ENUM ('PREPAID', 'COD', 'CREDIT');

-- CreateEnum
CREATE TYPE "BulkImportStatus" AS ENUM ('QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED');

-- AlterEnum
ALTER TYPE "ShipmentStatus" ADD VALUE 'CANCELLED';

-- DropIndex
DROP INDEX "shipments_tenant_id_created_at_idx";

-- DropIndex
DROP INDEX "shipments_tenant_id_status_idx";

-- AlterTable
ALTER TABLE "shipments" ADD COLUMN     "assigned_agent_name" VARCHAR(140),
ADD COLUMN     "booking_id" UUID,
ADD COLUMN     "branch_id" UUID,
ADD COLUMN     "cancellation_reason" VARCHAR(255),
ADD COLUMN     "cancelled_at" TIMESTAMP(3),
ADD COLUMN     "cancelled_by_id" UUID,
ADD COLUMN     "customer_name" VARCHAR(160),
ADD COLUMN     "delivery_instructions" VARCHAR(500),
ADD COLUMN     "destination_address" VARCHAR(240) NOT NULL DEFAULT '',
ADD COLUMN     "destination_postal_code" VARCHAR(10) NOT NULL DEFAULT '1000',
ADD COLUMN     "destination_province" VARCHAR(100) NOT NULL DEFAULT 'Metro Manila',
ADD COLUMN     "estimated_delivery_at" TIMESTAMP(3),
ADD COLUMN     "freight_fee_php" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "height_cm" DECIMAL(8,2),
ADD COLUMN     "hub_id" UUID,
ADD COLUMN     "length_cm" DECIMAL(8,2),
ADD COLUMN     "origin_postal_code" VARCHAR(10) NOT NULL DEFAULT '1000',
ADD COLUMN     "origin_province" VARCHAR(100) NOT NULL DEFAULT 'Metro Manila',
ADD COLUMN     "package_quantity" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "parcel_description" VARCHAR(240) NOT NULL DEFAULT 'General Parcel',
ADD COLUMN     "payment_type" "PaymentType" NOT NULL DEFAULT 'PREPAID',
ADD COLUMN     "pickup_address" VARCHAR(240) NOT NULL DEFAULT '',
ADD COLUMN     "pickup_schedule_at" TIMESTAMP(3),
ADD COLUMN     "receiver_name" VARCHAR(140) NOT NULL DEFAULT 'Receiver',
ADD COLUMN     "receiver_phone" VARCHAR(32) NOT NULL DEFAULT '',
ADD COLUMN     "selected_service" "ServiceLevel" NOT NULL DEFAULT 'STANDARD',
ADD COLUMN     "sender_name" VARCHAR(140) NOT NULL DEFAULT 'Sender',
ADD COLUMN     "sender_phone" VARCHAR(32) NOT NULL DEFAULT '',
ADD COLUMN     "shipment_ref" VARCHAR(64),
ADD COLUMN     "shipment_type" "ShipmentType" NOT NULL DEFAULT 'PARCEL',
ADD COLUMN     "weight_kg" DECIMAL(10,2) NOT NULL DEFAULT 1,
ADD COLUMN     "width_cm" DECIMAL(8,2);

-- CreateTable
CREATE TABLE "tenant_sequences" (
    "tenant_id" UUID NOT NULL,
    "sequence_key" VARCHAR(40) NOT NULL,
    "current_value" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "tenant_sequences_pkey" PRIMARY KEY ("tenant_id","sequence_key")
);

-- CreateTable
CREATE TABLE "bookings" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "booking_ref" VARCHAR(64) NOT NULL,
    "business_type" "BusinessType" NOT NULL,
    "status" "BookingStatus" NOT NULL DEFAULT 'DRAFT',
    "branch_id" UUID,
    "hub_id" UUID,
    "customer_name" VARCHAR(160) NOT NULL,
    "service_type" "ServiceLevel" NOT NULL DEFAULT 'STANDARD',
    "pickup_schedule_at" TIMESTAMP(3),
    "notes" TEXT,
    "workflow_data" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_histories" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "booking_id" UUID NOT NULL,
    "actor_user_id" UUID,
    "action" VARCHAR(80) NOT NULL,
    "previous_status" "BookingStatus",
    "new_status" "BookingStatus",
    "notes" VARCHAR(255),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "booking_histories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shipment_events" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "shipment_id" UUID NOT NULL,
    "status" VARCHAR(64) NOT NULL,
    "location" VARCHAR(160) NOT NULL,
    "description" VARCHAR(255) NOT NULL,
    "actor_user_id" UUID,
    "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shipment_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shipment_histories" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "shipment_id" UUID NOT NULL,
    "actor_user_id" UUID,
    "action" VARCHAR(80) NOT NULL,
    "field_changed" VARCHAR(80),
    "old_value" VARCHAR(255),
    "new_value" VARCHAR(255),
    "notes" VARCHAR(255),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shipment_histories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shipment_documents" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "shipment_id" UUID NOT NULL,
    "doc_type" VARCHAR(40) NOT NULL,
    "file_name" VARCHAR(180) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shipment_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bulk_import_jobs" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "created_by_id" UUID,
    "file_name" VARCHAR(200) NOT NULL,
    "status" "BulkImportStatus" NOT NULL DEFAULT 'QUEUED',
    "total_rows" INTEGER NOT NULL DEFAULT 0,
    "processed_rows" INTEGER NOT NULL DEFAULT 0,
    "success_count" INTEGER NOT NULL DEFAULT 0,
    "error_count" INTEGER NOT NULL DEFAULT 0,
    "column_mapping" JSONB NOT NULL,
    "summary" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "bulk_import_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bulk_import_row_errors" (
    "id" UUID NOT NULL,
    "job_id" UUID NOT NULL,
    "row_number" INTEGER NOT NULL,
    "raw_row" JSONB NOT NULL,
    "error_message" VARCHAR(500) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bulk_import_row_errors_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "bookings_tenant_id_status_created_at_idx" ON "bookings"("tenant_id", "status", "created_at" DESC);

-- CreateIndex
CREATE INDEX "bookings_tenant_id_business_type_idx" ON "bookings"("tenant_id", "business_type");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_tenant_id_booking_ref_key" ON "bookings"("tenant_id", "booking_ref");

-- CreateIndex
CREATE INDEX "booking_histories_tenant_id_booking_id_created_at_idx" ON "booking_histories"("tenant_id", "booking_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "shipment_events_tenant_id_shipment_id_occurred_at_idx" ON "shipment_events"("tenant_id", "shipment_id", "occurred_at" DESC);

-- CreateIndex
CREATE INDEX "shipment_histories_tenant_id_shipment_id_created_at_idx" ON "shipment_histories"("tenant_id", "shipment_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "shipment_documents_tenant_id_shipment_id_idx" ON "shipment_documents"("tenant_id", "shipment_id");

-- CreateIndex
CREATE INDEX "bulk_import_jobs_tenant_id_created_at_idx" ON "bulk_import_jobs"("tenant_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "bulk_import_row_errors_job_id_row_number_idx" ON "bulk_import_row_errors"("job_id", "row_number");

-- CreateIndex
CREATE INDEX "shipments_tenant_id_status_created_at_idx" ON "shipments"("tenant_id", "status", "created_at" DESC);

-- CreateIndex
CREATE INDEX "shipments_tenant_id_branch_id_created_at_idx" ON "shipments"("tenant_id", "branch_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "shipments_tenant_id_hub_id_created_at_idx" ON "shipments"("tenant_id", "hub_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "shipments_tenant_id_customer_name_idx" ON "shipments"("tenant_id", "customer_name");

-- CreateIndex
CREATE UNIQUE INDEX "shipments_tenant_id_shipment_ref_key" ON "shipments"("tenant_id", "shipment_ref");

-- AddForeignKey
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_sequences" ADD CONSTRAINT "tenant_sequences_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_histories" ADD CONSTRAINT "booking_histories_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipment_events" ADD CONSTRAINT "shipment_events_shipment_id_fkey" FOREIGN KEY ("shipment_id") REFERENCES "shipments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipment_histories" ADD CONSTRAINT "shipment_histories_shipment_id_fkey" FOREIGN KEY ("shipment_id") REFERENCES "shipments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipment_documents" ADD CONSTRAINT "shipment_documents_shipment_id_fkey" FOREIGN KEY ("shipment_id") REFERENCES "shipments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bulk_import_jobs" ADD CONSTRAINT "bulk_import_jobs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bulk_import_row_errors" ADD CONSTRAINT "bulk_import_row_errors_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "bulk_import_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Enable PostgreSQL Row-Level Security (RLS) on Phase 4 tenant-scoped tables
ALTER TABLE "tenant_sequences" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "bookings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "booking_histories" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "shipment_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "shipment_histories" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "shipment_documents" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "bulk_import_jobs" ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_tenant_sequences ON "tenant_sequences"
  USING (COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), tenant_id::text) = tenant_id::text);

CREATE POLICY tenant_isolation_bookings ON "bookings"
  USING (COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), tenant_id::text) = tenant_id::text);

CREATE POLICY tenant_isolation_booking_histories ON "booking_histories"
  USING (COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), tenant_id::text) = tenant_id::text);

CREATE POLICY tenant_isolation_shipment_events ON "shipment_events"
  USING (COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), tenant_id::text) = tenant_id::text);

CREATE POLICY tenant_isolation_shipment_histories ON "shipment_histories"
  USING (COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), tenant_id::text) = tenant_id::text);

CREATE POLICY tenant_isolation_shipment_documents ON "shipment_documents"
  USING (COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), tenant_id::text) = tenant_id::text);

CREATE POLICY tenant_isolation_bulk_import_jobs ON "bulk_import_jobs"
  USING (COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), tenant_id::text) = tenant_id::text);
