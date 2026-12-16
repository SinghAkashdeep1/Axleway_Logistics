-- CreateEnum
CREATE TYPE "LocationType" AS ENUM ('BRANCH', 'HUB', 'WAREHOUSE', 'ZONE');

-- CreateEnum
CREATE TYPE "AuthTokenType" AS ENUM ('EMAIL_VERIFY', 'PASSWORD_RESET', 'USER_INVITE');

-- AlterTable
ALTER TABLE "roles" ADD COLUMN     "is_active" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "email_verified_at" TIMESTAMP(3),
ADD COLUMN     "is_platform_admin" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "suspended_reason" VARCHAR(255);

-- CreateTable
CREATE TABLE "user_location_assignments" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "location_type" "LocationType" NOT NULL,
    "location_id" VARCHAR(120) NOT NULL,
    "location_name" VARCHAR(160) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_location_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_sessions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "family_id" UUID NOT NULL,
    "refresh_token_hash" VARCHAR(255) NOT NULL,
    "user_agent" VARCHAR(500),
    "ip_address" VARCHAR(64),
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auth_tokens" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" "AuthTokenType" NOT NULL,
    "token_hash" VARCHAR(255) NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auth_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "login_activities" (
    "id" UUID NOT NULL,
    "tenant_id" UUID,
    "user_id" UUID,
    "email" VARCHAR(180) NOT NULL,
    "success" BOOLEAN NOT NULL,
    "failure_reason" VARCHAR(120),
    "ip_address" VARCHAR(64),
    "user_agent" VARCHAR(500),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "login_activities_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "user_location_assignments_tenant_id_user_id_idx" ON "user_location_assignments"("tenant_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_location_assignments_tenant_id_user_id_location_type_l_key" ON "user_location_assignments"("tenant_id", "user_id", "location_type", "location_id");

-- CreateIndex
CREATE INDEX "user_sessions_tenant_id_user_id_idx" ON "user_sessions"("tenant_id", "user_id");

-- CreateIndex
CREATE INDEX "user_sessions_family_id_idx" ON "user_sessions"("family_id");

-- CreateIndex
CREATE INDEX "user_sessions_expires_at_idx" ON "user_sessions"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "auth_tokens_token_hash_key" ON "auth_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "auth_tokens_tenant_id_user_id_type_idx" ON "auth_tokens"("tenant_id", "user_id", "type");

-- CreateIndex
CREATE INDEX "login_activities_tenant_id_created_at_idx" ON "login_activities"("tenant_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "login_activities_user_id_created_at_idx" ON "login_activities"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "users_email_idx" ON "users"("email");

-- AddForeignKey
ALTER TABLE "user_location_assignments" ADD CONSTRAINT "user_location_assignments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_location_assignments" ADD CONSTRAINT "user_location_assignments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_sessions" ADD CONSTRAINT "user_sessions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_sessions" ADD CONSTRAINT "user_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auth_tokens" ADD CONSTRAINT "auth_tokens_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auth_tokens" ADD CONSTRAINT "auth_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "login_activities" ADD CONSTRAINT "login_activities_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "login_activities" ADD CONSTRAINT "login_activities_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Enable PostgreSQL Row-Level Security (RLS) on tenant-scoped tables
ALTER TABLE "companies" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "branches" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "hubs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "user_role_assignments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "user_location_assignments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "user_sessions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "auth_tokens" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "audit_logs" ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_companies ON "companies"
  USING (COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), tenant_id::text) = tenant_id::text);

CREATE POLICY tenant_isolation_branches ON "branches"
  USING (COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), tenant_id::text) = tenant_id::text);

CREATE POLICY tenant_isolation_hubs ON "hubs"
  USING (COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), tenant_id::text) = tenant_id::text);

CREATE POLICY tenant_isolation_user_role_assignments ON "user_role_assignments"
  USING (COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), tenant_id::text) = tenant_id::text);

CREATE POLICY tenant_isolation_user_location_assignments ON "user_location_assignments"
  USING (COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), tenant_id::text) = tenant_id::text);

CREATE POLICY tenant_isolation_user_sessions ON "user_sessions"
  USING (COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), tenant_id::text) = tenant_id::text);

CREATE POLICY tenant_isolation_auth_tokens ON "auth_tokens"
  USING (COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), tenant_id::text) = tenant_id::text);

CREATE POLICY tenant_isolation_audit_logs ON "audit_logs"
  USING (COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), tenant_id::text) = tenant_id::text);
