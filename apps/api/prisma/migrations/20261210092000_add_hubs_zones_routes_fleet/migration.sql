-- CreateEnum
CREATE TYPE "TransportMode" AS ENUM ('LINEHAUL_TRUCK', 'AIR_CARGO', 'SEA_RORO');

-- CreateEnum
CREATE TYPE "HubActionType" AS ENUM ('RECEIVE', 'SCAN', 'DISPATCH', 'TRANSFER');

-- CreateEnum
CREATE TYPE "VehicleAvailability" AS ENUM ('AVAILABLE', 'ASSIGNED', 'UNAVAILABLE', 'MAINTENANCE');

-- CreateEnum
CREATE TYPE "MaintenanceStatus" AS ENUM ('OK', 'DUE', 'IN_SERVICE');

-- CreateEnum
CREATE TYPE "TripStatus" AS ENUM ('SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- AlterTable
ALTER TABLE "hubs" ADD COLUMN     "capacity_parcels" INTEGER,
ADD COLUMN     "email" VARCHAR(160),
ADD COLUMN     "latitude" DECIMAL(9,6),
ADD COLUMN     "longitude" DECIMAL(9,6),
ADD COLUMN     "phone" VARCHAR(32);

-- CreateTable
CREATE TABLE "delivery_zones" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "hub_id" UUID,
    "code" VARCHAR(32) NOT NULL,
    "name" VARCHAR(140) NOT NULL,
    "boundary_geojson" JSONB,
    "postal_codes" TEXT[],
    "supported_services" TEXT[],
    "assigned_agent_ids" TEXT[],
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "delivery_zones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hub_routes" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "name" VARCHAR(140) NOT NULL,
    "origin_hub_id" UUID NOT NULL,
    "destination_hub_id" UUID NOT NULL,
    "transit_hours" INTEGER NOT NULL DEFAULT 24,
    "distance_km" DECIMAL(8,2),
    "transport_mode" "TransportMode" NOT NULL DEFAULT 'LINEHAUL_TRUCK',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hub_routes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hub_transfers" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "shipment_id" UUID NOT NULL,
    "from_hub_id" UUID,
    "to_hub_id" UUID,
    "action_type" "HubActionType" NOT NULL,
    "actor_user_id" UUID,
    "notes" VARCHAR(255),
    "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hub_transfers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fleet_vehicles" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "registration_number" VARCHAR(40) NOT NULL,
    "vehicle_type" VARCHAR(80) NOT NULL,
    "capacity_kg" DECIMAL(10,2) NOT NULL,
    "availability" "VehicleAvailability" NOT NULL DEFAULT 'AVAILABLE',
    "maintenance_status" "MaintenanceStatus" NOT NULL DEFAULT 'OK',
    "assigned_driver_name" VARCHAR(140),
    "assigned_driver_phone" VARCHAR(32),
    "assigned_route_id" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fleet_vehicles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fleet_trips" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "route_id" UUID,
    "driver_name" VARCHAR(140) NOT NULL,
    "status" "TripStatus" NOT NULL DEFAULT 'SCHEDULED',
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "notes" VARCHAR(255),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fleet_trips_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "delivery_zones_tenant_id_is_active_idx" ON "delivery_zones"("tenant_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_zones_tenant_id_code_key" ON "delivery_zones"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "hub_routes_tenant_id_is_active_idx" ON "hub_routes"("tenant_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "hub_routes_tenant_id_code_key" ON "hub_routes"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "hub_transfers_tenant_id_occurred_at_idx" ON "hub_transfers"("tenant_id", "occurred_at" DESC);

-- CreateIndex
CREATE INDEX "hub_transfers_tenant_id_shipment_id_idx" ON "hub_transfers"("tenant_id", "shipment_id");

-- CreateIndex
CREATE INDEX "fleet_vehicles_tenant_id_availability_is_active_idx" ON "fleet_vehicles"("tenant_id", "availability", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "fleet_vehicles_tenant_id_registration_number_key" ON "fleet_vehicles"("tenant_id", "registration_number");

-- CreateIndex
CREATE INDEX "fleet_trips_tenant_id_vehicle_id_created_at_idx" ON "fleet_trips"("tenant_id", "vehicle_id", "created_at" DESC);

-- AddForeignKey
ALTER TABLE "delivery_zones" ADD CONSTRAINT "delivery_zones_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_zones" ADD CONSTRAINT "delivery_zones_hub_id_fkey" FOREIGN KEY ("hub_id") REFERENCES "hubs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hub_routes" ADD CONSTRAINT "hub_routes_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hub_routes" ADD CONSTRAINT "hub_routes_origin_hub_id_fkey" FOREIGN KEY ("origin_hub_id") REFERENCES "hubs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hub_routes" ADD CONSTRAINT "hub_routes_destination_hub_id_fkey" FOREIGN KEY ("destination_hub_id") REFERENCES "hubs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hub_transfers" ADD CONSTRAINT "hub_transfers_from_hub_id_fkey" FOREIGN KEY ("from_hub_id") REFERENCES "hubs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hub_transfers" ADD CONSTRAINT "hub_transfers_to_hub_id_fkey" FOREIGN KEY ("to_hub_id") REFERENCES "hubs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fleet_vehicles" ADD CONSTRAINT "fleet_vehicles_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fleet_vehicles" ADD CONSTRAINT "fleet_vehicles_assigned_route_id_fkey" FOREIGN KEY ("assigned_route_id") REFERENCES "hub_routes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fleet_trips" ADD CONSTRAINT "fleet_trips_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fleet_trips" ADD CONSTRAINT "fleet_trips_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "fleet_vehicles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fleet_trips" ADD CONSTRAINT "fleet_trips_route_id_fkey" FOREIGN KEY ("route_id") REFERENCES "hub_routes"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Enable PostgreSQL Row-Level Security (RLS) on Phase 7 tenant-scoped tables
ALTER TABLE "delivery_zones" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "hub_routes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "hub_transfers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "fleet_vehicles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "fleet_trips" ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_delivery_zones ON "delivery_zones"
  USING (COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), tenant_id::text) = tenant_id::text);

CREATE POLICY tenant_isolation_hub_routes ON "hub_routes"
  USING (COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), tenant_id::text) = tenant_id::text);

CREATE POLICY tenant_isolation_hub_transfers ON "hub_transfers"
  USING (COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), tenant_id::text) = tenant_id::text);

CREATE POLICY tenant_isolation_fleet_vehicles ON "fleet_vehicles"
  USING (COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), tenant_id::text) = tenant_id::text);

CREATE POLICY tenant_isolation_fleet_trips ON "fleet_trips"
  USING (COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), tenant_id::text) = tenant_id::text);
