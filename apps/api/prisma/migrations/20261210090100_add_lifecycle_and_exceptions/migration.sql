-- CreateEnum
CREATE TYPE "ExceptionType" AS ENUM ('FAILED_PICKUP', 'FAILED_DELIVERY', 'DELAYED_SHIPMENT', 'DAMAGED_SHIPMENT', 'LOST_SHIPMENT', 'ON_HOLD', 'RTO');

-- CreateEnum
CREATE TYPE "ExceptionStatus" AS ENUM ('OPEN', 'INVESTIGATING', 'RESOLVED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ShipmentStatus" ADD VALUE 'BOOKING_CREATED';
ALTER TYPE "ShipmentStatus" ADD VALUE 'SHIPMENT_CREATED';
ALTER TYPE "ShipmentStatus" ADD VALUE 'PICKUP_SCHEDULED';
ALTER TYPE "ShipmentStatus" ADD VALUE 'PICKUP_ASSIGNED';
ALTER TYPE "ShipmentStatus" ADD VALUE 'PICKED_UP';
ALTER TYPE "ShipmentStatus" ADD VALUE 'RECEIVED_AT_HUB';
ALTER TYPE "ShipmentStatus" ADD VALUE 'PROCESSING';
ALTER TYPE "ShipmentStatus" ADD VALUE 'DISPATCHED';
ALTER TYPE "ShipmentStatus" ADD VALUE 'ARRIVED_AT_DESTINATION_HUB';
ALTER TYPE "ShipmentStatus" ADD VALUE 'DELIVERY_FAILED';
ALTER TYPE "ShipmentStatus" ADD VALUE 'ON_HOLD';
ALTER TYPE "ShipmentStatus" ADD VALUE 'EXCEPTION';
ALTER TYPE "ShipmentStatus" ADD VALUE 'RETURN_INITIATED';
ALTER TYPE "ShipmentStatus" ADD VALUE 'RETURNING_TO_ORIGIN';
ALTER TYPE "ShipmentStatus" ADD VALUE 'RETURNED_TO_SENDER';

-- AlterTable
ALTER TABLE "shipment_events" ADD COLUMN     "event_type" VARCHAR(64) NOT NULL DEFAULT 'STATUS_CHANGE',
ADD COLUMN     "idempotency_key" VARCHAR(140),
ADD COLUMN     "metadata" JSONB,
ADD COLUMN     "new_status" VARCHAR(64) NOT NULL DEFAULT '',
ADD COLUMN     "previous_status" VARCHAR(64);

-- CreateTable
CREATE TABLE "shipment_exceptions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "shipment_id" UUID NOT NULL,
    "exception_type" "ExceptionType" NOT NULL,
    "status" "ExceptionStatus" NOT NULL DEFAULT 'OPEN',
    "reason" VARCHAR(500) NOT NULL,
    "resolution" VARCHAR(500),
    "responsible_user_id" UUID,
    "created_by_id" UUID,
    "resolved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shipment_exceptions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "shipment_exceptions_tenant_id_shipment_id_status_idx" ON "shipment_exceptions"("tenant_id", "shipment_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "shipment_events_idempotency_key_key" ON "shipment_events"("idempotency_key");

-- AddForeignKey
ALTER TABLE "shipment_exceptions" ADD CONSTRAINT "shipment_exceptions_shipment_id_fkey" FOREIGN KEY ("shipment_id") REFERENCES "shipments"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Enable PostgreSQL Row-Level Security (RLS) on shipment_exceptions
ALTER TABLE "shipment_exceptions" ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_shipment_exceptions ON "shipment_exceptions"
  USING (COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), tenant_id::text) = tenant_id::text);
