-- CreateEnum
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'InAppNotificationSeverity') THEN
        CREATE TYPE "InAppNotificationSeverity" AS ENUM ('INFO', 'SUCCESS', 'WARNING', 'ERROR');
    END IF;
END
$$;

-- AlterTable
ALTER TABLE "marketing_inquiries" ADD COLUMN IF NOT EXISTS "reference_id" VARCHAR(40);

-- AlterTable
ALTER TABLE "subscription_invoices" ADD COLUMN IF NOT EXISTS "paid_at" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "stripe_session_id" VARCHAR(120);

-- AlterTable
ALTER TABLE "subscription_plans" ADD COLUMN IF NOT EXISTS "stripe_annual_price_id" VARCHAR(120),
ADD COLUMN IF NOT EXISTS "stripe_monthly_price_id" VARCHAR(120);

-- AlterTable
ALTER TABLE "tenant_subscriptions" ADD COLUMN IF NOT EXISTS "stripe_customer_id" VARCHAR(120),
ADD COLUMN IF NOT EXISTS "stripe_subscription_id" VARCHAR(120);

-- CreateTable
CREATE TABLE IF NOT EXISTS "in_app_notifications" (
    "id" UUID NOT NULL,
    "tenant_id" UUID,
    "user_id" UUID,
    "actor_user_id" UUID,
    "is_super_admin" BOOLEAN NOT NULL DEFAULT false,
    "event" VARCHAR(80) NOT NULL,
    "title" VARCHAR(180) NOT NULL,
    "message" VARCHAR(500) NOT NULL,
    "severity" "InAppNotificationSeverity" NOT NULL DEFAULT 'INFO',
    "resource_type" VARCHAR(64),
    "resource_id" VARCHAR(100),
    "action_url" VARCHAR(255),
    "metadata" JSONB,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "in_app_notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "in_app_notifications_tenant_id_is_read_created_at_idx" ON "in_app_notifications"("tenant_id", "is_read", "created_at" DESC);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "in_app_notifications_tenant_id_user_id_is_read_created_at_idx" ON "in_app_notifications"("tenant_id", "user_id", "is_read", "created_at" DESC);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "in_app_notifications_is_super_admin_is_read_created_at_idx" ON "in_app_notifications"("is_super_admin", "is_read", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "marketing_inquiries_reference_id_key" ON "marketing_inquiries"("reference_id");

-- AddForeignKey
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'in_app_notifications_tenant_id_fkey'
    ) THEN
        ALTER TABLE "in_app_notifications"
            ADD CONSTRAINT "in_app_notifications_tenant_id_fkey"
            FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END
$$;

