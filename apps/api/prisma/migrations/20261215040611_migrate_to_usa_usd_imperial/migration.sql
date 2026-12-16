/*
  Warnings:

  - You are about to drop the column `province` on the `branches` table. All the data in the column will be lost.
  - You are about to drop the column `cod_amount_php` on the `cod_records` table. All the data in the column will be lost.
  - You are about to drop the column `collected_amount_php` on the `cod_records` table. All the data in the column will be lost.
  - You are about to drop the column `total_amount_php` on the `cod_settlements` table. All the data in the column will be lost.
  - You are about to drop the column `province` on the `companies` table. All the data in the column will be lost.
  - You are about to drop the column `province` on the `customer_addresses` table. All the data in the column will be lost.
  - You are about to drop the column `capacity_kg` on the `fleet_vehicles` table. All the data in the column will be lost.
  - You are about to drop the column `distance_km` on the `hub_routes` table. All the data in the column will be lost.
  - You are about to drop the column `province` on the `hubs` table. All the data in the column will be lost.
  - You are about to drop the column `amount_php` on the `payment_transactions` table. All the data in the column will be lost.
  - You are about to drop the column `province` on the `pickup_requests` table. All the data in the column will be lost.
  - You are about to drop the column `amount_php` on the `pricing_additional_charges` table. All the data in the column will be lost.
  - You are about to drop the column `base_rate_php` on the `pricing_rate_cards` table. All the data in the column will be lost.
  - You are about to drop the column `min_weight_kg` on the `pricing_rate_cards` table. All the data in the column will be lost.
  - You are about to drop the column `per_kg_rate_php` on the `pricing_rate_cards` table. All the data in the column will be lost.
  - You are about to drop the column `subtotal_php` on the `shipment_invoices` table. All the data in the column will be lost.
  - You are about to drop the column `tax_php` on the `shipment_invoices` table. All the data in the column will be lost.
  - You are about to drop the column `total_php` on the `shipment_invoices` table. All the data in the column will be lost.
  - You are about to drop the column `cod_amount_php` on the `shipments` table. All the data in the column will be lost.
  - You are about to drop the column `destination_province` on the `shipments` table. All the data in the column will be lost.
  - You are about to drop the column `freight_fee_php` on the `shipments` table. All the data in the column will be lost.
  - You are about to drop the column `height_cm` on the `shipments` table. All the data in the column will be lost.
  - You are about to drop the column `length_cm` on the `shipments` table. All the data in the column will be lost.
  - You are about to drop the column `origin_province` on the `shipments` table. All the data in the column will be lost.
  - You are about to drop the column `weight_kg` on the `shipments` table. All the data in the column will be lost.
  - You are about to drop the column `width_cm` on the `shipments` table. All the data in the column will be lost.
  - You are about to drop the column `amount_php` on the `subscription_invoices` table. All the data in the column will be lost.
  - You are about to drop the column `annual_price_php` on the `subscription_plans` table. All the data in the column will be lost.
  - You are about to drop the column `monthly_price_php` on the `subscription_plans` table. All the data in the column will be lost.
  - You are about to drop the column `capacity_sqm` on the `warehouses` table. All the data in the column will be lost.
  - You are about to drop the column `province` on the `warehouses` table. All the data in the column will be lost.
  - Added the required column `state` to the `branches` table without a default value. This is not possible if the table is not empty.
  - Added the required column `cod_amount_usd` to the `cod_records` table without a default value. This is not possible if the table is not empty.
  - Added the required column `total_amount_usd` to the `cod_settlements` table without a default value. This is not possible if the table is not empty.
  - Added the required column `state` to the `companies` table without a default value. This is not possible if the table is not empty.
  - Added the required column `state` to the `customer_addresses` table without a default value. This is not possible if the table is not empty.
  - Added the required column `capacity_lbs` to the `fleet_vehicles` table without a default value. This is not possible if the table is not empty.
  - Added the required column `state` to the `hubs` table without a default value. This is not possible if the table is not empty.
  - Added the required column `amount_usd` to the `payment_transactions` table without a default value. This is not possible if the table is not empty.
  - Added the required column `state` to the `pickup_requests` table without a default value. This is not possible if the table is not empty.
  - Added the required column `amount_usd` to the `pricing_additional_charges` table without a default value. This is not possible if the table is not empty.
  - Added the required column `base_rate_usd` to the `pricing_rate_cards` table without a default value. This is not possible if the table is not empty.
  - Added the required column `per_lb_rate_usd` to the `pricing_rate_cards` table without a default value. This is not possible if the table is not empty.
  - Added the required column `subtotal_usd` to the `shipment_invoices` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tax_usd` to the `shipment_invoices` table without a default value. This is not possible if the table is not empty.
  - Added the required column `total_usd` to the `shipment_invoices` table without a default value. This is not possible if the table is not empty.
  - Added the required column `amount_usd` to the `subscription_invoices` table without a default value. This is not possible if the table is not empty.
  - Added the required column `annual_price_usd` to the `subscription_plans` table without a default value. This is not possible if the table is not empty.
  - Added the required column `monthly_price_usd` to the `subscription_plans` table without a default value. This is not possible if the table is not empty.
  - Added the required column `state` to the `warehouses` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "branches" DROP COLUMN "province",
ADD COLUMN     "state" VARCHAR(100) NOT NULL;

-- AlterTable
ALTER TABLE "cod_records" DROP COLUMN "cod_amount_php",
DROP COLUMN "collected_amount_php",
ADD COLUMN     "cod_amount_usd" DECIMAL(12,2) NOT NULL,
ADD COLUMN     "collected_amount_usd" DECIMAL(12,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "cod_settlements" DROP COLUMN "total_amount_php",
ADD COLUMN     "total_amount_usd" DECIMAL(12,2) NOT NULL;

-- AlterTable
ALTER TABLE "companies" DROP COLUMN "province",
ADD COLUMN     "state" VARCHAR(100) NOT NULL,
ALTER COLUMN "country_code" SET DEFAULT 'US';

-- AlterTable
ALTER TABLE "customer_addresses" DROP COLUMN "province",
ADD COLUMN     "state" VARCHAR(100) NOT NULL;

-- AlterTable
ALTER TABLE "fleet_vehicles" DROP COLUMN "capacity_kg",
ADD COLUMN     "capacity_lbs" DECIMAL(10,2) NOT NULL;

-- AlterTable
ALTER TABLE "hub_routes" DROP COLUMN "distance_km",
ADD COLUMN     "distance_miles" DECIMAL(8,2);

-- AlterTable
ALTER TABLE "hubs" DROP COLUMN "province",
ADD COLUMN     "state" VARCHAR(100) NOT NULL;

-- AlterTable
ALTER TABLE "payment_transactions" DROP COLUMN "amount_php",
ADD COLUMN     "amount_usd" DECIMAL(12,2) NOT NULL;

-- AlterTable
ALTER TABLE "pickup_requests" DROP COLUMN "province",
ADD COLUMN     "state" VARCHAR(100) NOT NULL;

-- AlterTable
ALTER TABLE "pricing_additional_charges" DROP COLUMN "amount_php",
ADD COLUMN     "amount_usd" DECIMAL(12,2) NOT NULL;

-- AlterTable
ALTER TABLE "pricing_rate_cards" DROP COLUMN "base_rate_php",
DROP COLUMN "min_weight_kg",
DROP COLUMN "per_kg_rate_php",
ADD COLUMN     "base_rate_usd" DECIMAL(12,2) NOT NULL,
ADD COLUMN     "min_weight_lbs" DECIMAL(8,2) NOT NULL DEFAULT 1,
ADD COLUMN     "per_lb_rate_usd" DECIMAL(12,2) NOT NULL,
ALTER COLUMN "tax_rate_percent" SET DEFAULT 8.25;

-- AlterTable
ALTER TABLE "shipment_invoices" DROP COLUMN "subtotal_php",
DROP COLUMN "tax_php",
DROP COLUMN "total_php",
ADD COLUMN     "subtotal_usd" DECIMAL(12,2) NOT NULL,
ADD COLUMN     "tax_usd" DECIMAL(12,2) NOT NULL,
ADD COLUMN     "total_usd" DECIMAL(12,2) NOT NULL,
ALTER COLUMN "currency" SET DEFAULT 'USD';

-- AlterTable
ALTER TABLE "shipments" DROP COLUMN "cod_amount_php",
DROP COLUMN "destination_province",
DROP COLUMN "freight_fee_php",
DROP COLUMN "height_cm",
DROP COLUMN "length_cm",
DROP COLUMN "origin_province",
DROP COLUMN "weight_kg",
DROP COLUMN "width_cm",
ADD COLUMN     "cod_amount_usd" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "destination_state" VARCHAR(100) NOT NULL DEFAULT 'New York',
ADD COLUMN     "freight_fee_usd" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "height_in" DECIMAL(8,2),
ADD COLUMN     "length_in" DECIMAL(8,2),
ADD COLUMN     "origin_state" VARCHAR(100) NOT NULL DEFAULT 'New York',
ADD COLUMN     "weight_lbs" DECIMAL(10,2) NOT NULL DEFAULT 1,
ADD COLUMN     "width_in" DECIMAL(8,2),
ALTER COLUMN "destination_postal_code" SET DEFAULT '10001',
ALTER COLUMN "origin_postal_code" SET DEFAULT '10001';

-- AlterTable
ALTER TABLE "subscription_invoices" DROP COLUMN "amount_php",
ADD COLUMN     "amount_usd" DECIMAL(12,2) NOT NULL,
ALTER COLUMN "currency" SET DEFAULT 'USD';

-- AlterTable
ALTER TABLE "subscription_plans" DROP COLUMN "annual_price_php",
DROP COLUMN "monthly_price_php",
ADD COLUMN     "annual_price_usd" DECIMAL(12,2) NOT NULL,
ADD COLUMN     "monthly_price_usd" DECIMAL(12,2) NOT NULL;

-- AlterTable
ALTER TABLE "tenants" ALTER COLUMN "currency" SET DEFAULT 'USD',
ALTER COLUMN "timezone" SET DEFAULT 'America/New_York',
ALTER COLUMN "country_code" SET DEFAULT 'US';

-- AlterTable
ALTER TABLE "warehouses" DROP COLUMN "capacity_sqm",
DROP COLUMN "province",
ADD COLUMN     "capacity_sqft" INTEGER,
ADD COLUMN     "state" VARCHAR(100) NOT NULL;
