-- Add parent_user_id to users for parent-child admin user hierarchy
ALTER TABLE "users" ADD COLUMN "parent_user_id" UUID;

ALTER TABLE "users"
  ADD CONSTRAINT "users_parent_user_id_fkey"
  FOREIGN KEY ("parent_user_id") REFERENCES "users"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "users_tenant_id_parent_user_id_idx" ON "users"("tenant_id", "parent_user_id");

