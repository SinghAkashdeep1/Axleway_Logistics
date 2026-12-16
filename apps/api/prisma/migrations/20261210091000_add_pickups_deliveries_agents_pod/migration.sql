-- CreateEnum
CREATE TYPE "AgentAvailability" AS ENUM ('AVAILABLE', 'ON_ROUTE', 'OFF_DUTY');

-- CreateEnum
CREATE TYPE "PickupStatus" AS ENUM ('REQUESTED', 'SCHEDULED', 'ASSIGNED', 'CONFIRMED', 'FAILED');

-- CreateEnum
CREATE TYPE "AssignmentStatus" AS ENUM ('ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'FAILED', 'REASSIGNED');

-- CreateEnum
CREATE TYPE "AttemptOutcome" AS ENUM ('DELIVERED', 'FAILED', 'RESCHEDULED');

-- CreateEnum
CREATE TYPE "AttemptNextAction" AS ENUM ('NONE', 'REDELIVER', 'RETURN_TO_ORIGIN', 'HOLD');

-- CreateTable
CREATE TABLE "delivery_agents" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "user_id" UUID,
    "agent_code" VARCHAR(32) NOT NULL,
    "full_name" VARCHAR(140) NOT NULL,
    "phone" VARCHAR(32) NOT NULL,
    "email" VARCHAR(160),
    "hub_id" UUID,
    "zone_name" VARCHAR(100),
    "vehicle_type" VARCHAR(60),
    "availability" "AgentAvailability" NOT NULL DEFAULT 'AVAILABLE',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "delivery_agents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pickup_requests" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "pickup_ref" VARCHAR(64) NOT NULL,
    "shipment_id" UUID,
    "customer_name" VARCHAR(160) NOT NULL,
    "contact_phone" VARCHAR(32) NOT NULL,
    "pickup_address" VARCHAR(240) NOT NULL,
    "city" VARCHAR(100) NOT NULL,
    "province" VARCHAR(100) NOT NULL,
    "postal_code" VARCHAR(10) NOT NULL,
    "scheduled_at" TIMESTAMP(3),
    "assigned_agent_id" UUID,
    "status" "PickupStatus" NOT NULL DEFAULT 'REQUESTED',
    "failure_reason" VARCHAR(255),
    "notes" VARCHAR(500),
    "confirmed_at" TIMESTAMP(3),
    "idempotency_key" VARCHAR(140),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pickup_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_assignments" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "shipment_id" UUID NOT NULL,
    "agent_id" UUID NOT NULL,
    "batch_code" VARCHAR(64),
    "status" "AssignmentStatus" NOT NULL DEFAULT 'ASSIGNED',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "assigned_by_id" UUID,
    "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),
    "notes" VARCHAR(255),

    CONSTRAINT "delivery_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_attempts" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "shipment_id" UUID NOT NULL,
    "assignment_id" UUID,
    "agent_id" UUID,
    "attempt_number" INTEGER NOT NULL DEFAULT 1,
    "attempted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "outcome" "AttemptOutcome" NOT NULL,
    "failure_reason" VARCHAR(255),
    "next_action" "AttemptNextAction" NOT NULL DEFAULT 'NONE',
    "notes" VARCHAR(500),
    "idempotency_key" VARCHAR(140),

    CONSTRAINT "delivery_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proof_of_deliveries" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "shipment_id" UUID NOT NULL,
    "agent_id" UUID,
    "recipient_name" VARCHAR(140) NOT NULL,
    "recipient_contact" VARCHAR(32),
    "signature_data_url" TEXT,
    "photo_evidence_url" TEXT,
    "delivered_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notes" VARCHAR(500),
    "idempotency_key" VARCHAR(140),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "proof_of_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "delivery_agents_tenant_id_is_active_availability_idx" ON "delivery_agents"("tenant_id", "is_active", "availability");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_agents_tenant_id_agent_code_key" ON "delivery_agents"("tenant_id", "agent_code");

-- CreateIndex
CREATE UNIQUE INDEX "pickup_requests_idempotency_key_key" ON "pickup_requests"("idempotency_key");

-- CreateIndex
CREATE INDEX "pickup_requests_tenant_id_status_scheduled_at_idx" ON "pickup_requests"("tenant_id", "status", "scheduled_at");

-- CreateIndex
CREATE UNIQUE INDEX "pickup_requests_tenant_id_pickup_ref_key" ON "pickup_requests"("tenant_id", "pickup_ref");

-- CreateIndex
CREATE INDEX "delivery_assignments_tenant_id_agent_id_is_active_idx" ON "delivery_assignments"("tenant_id", "agent_id", "is_active");

-- CreateIndex
CREATE INDEX "delivery_assignments_tenant_id_batch_code_idx" ON "delivery_assignments"("tenant_id", "batch_code");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_attempts_idempotency_key_key" ON "delivery_attempts"("idempotency_key");

-- CreateIndex
CREATE INDEX "delivery_attempts_tenant_id_shipment_id_attempted_at_idx" ON "delivery_attempts"("tenant_id", "shipment_id", "attempted_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "proof_of_deliveries_shipment_id_key" ON "proof_of_deliveries"("shipment_id");

-- CreateIndex
CREATE UNIQUE INDEX "proof_of_deliveries_idempotency_key_key" ON "proof_of_deliveries"("idempotency_key");

-- CreateIndex
CREATE INDEX "proof_of_deliveries_tenant_id_delivered_at_idx" ON "proof_of_deliveries"("tenant_id", "delivered_at" DESC);

-- AddForeignKey
ALTER TABLE "delivery_agents" ADD CONSTRAINT "delivery_agents_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pickup_requests" ADD CONSTRAINT "pickup_requests_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pickup_requests" ADD CONSTRAINT "pickup_requests_shipment_id_fkey" FOREIGN KEY ("shipment_id") REFERENCES "shipments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pickup_requests" ADD CONSTRAINT "pickup_requests_assigned_agent_id_fkey" FOREIGN KEY ("assigned_agent_id") REFERENCES "delivery_agents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_assignments" ADD CONSTRAINT "delivery_assignments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_assignments" ADD CONSTRAINT "delivery_assignments_shipment_id_fkey" FOREIGN KEY ("shipment_id") REFERENCES "shipments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_assignments" ADD CONSTRAINT "delivery_assignments_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "delivery_agents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_attempts" ADD CONSTRAINT "delivery_attempts_shipment_id_fkey" FOREIGN KEY ("shipment_id") REFERENCES "shipments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_attempts" ADD CONSTRAINT "delivery_attempts_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "delivery_assignments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_attempts" ADD CONSTRAINT "delivery_attempts_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "delivery_agents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proof_of_deliveries" ADD CONSTRAINT "proof_of_deliveries_shipment_id_fkey" FOREIGN KEY ("shipment_id") REFERENCES "shipments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proof_of_deliveries" ADD CONSTRAINT "proof_of_deliveries_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "delivery_agents"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Prevent duplicate active delivery assignments for the same shipment
CREATE UNIQUE INDEX "delivery_assignments_active_shipment_uidx"
  ON "delivery_assignments" ("shipment_id")
  WHERE "is_active" = true;

-- Enable PostgreSQL Row-Level Security (RLS) on Phase 6 tenant-scoped tables
ALTER TABLE "delivery_agents" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "pickup_requests" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "delivery_assignments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "delivery_attempts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "proof_of_deliveries" ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_delivery_agents ON "delivery_agents"
  USING (COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), tenant_id::text) = tenant_id::text);

CREATE POLICY tenant_isolation_pickup_requests ON "pickup_requests"
  USING (COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), tenant_id::text) = tenant_id::text);

CREATE POLICY tenant_isolation_delivery_assignments ON "delivery_assignments"
  USING (COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), tenant_id::text) = tenant_id::text);

CREATE POLICY tenant_isolation_delivery_attempts ON "delivery_attempts"
  USING (COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), tenant_id::text) = tenant_id::text);

CREATE POLICY tenant_isolation_proof_of_deliveries ON "proof_of_deliveries"
  USING (COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), tenant_id::text) = tenant_id::text);
