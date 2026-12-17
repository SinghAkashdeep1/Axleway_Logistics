-- Add employee_id to users (backfill existing rows before NOT NULL + UNIQUE)
ALTER TABLE "users" ADD COLUMN "employee_id" VARCHAR(64);

WITH ranked AS (
  SELECT
    u."id",
    COALESCE(
      NULLIF(UPPER(LEFT(REGEXP_REPLACE(t."slug", '[^a-zA-Z0-9]', '', 'g'), 4)), ''),
      'EMP'
    ) AS prefix,
    ROW_NUMBER() OVER (ORDER BY u."created_at" ASC, u."id" ASC) AS rn
  FROM "users" u
  LEFT JOIN "tenants" t ON t."id" = u."tenant_id"
)
UPDATE "users" u
SET "employee_id" = ranked.prefix || '-' || LPAD(ranked.rn::text, 4, '0')
FROM ranked
WHERE u."id" = ranked."id" AND u."employee_id" IS NULL;

ALTER TABLE "users" ALTER COLUMN "employee_id" SET NOT NULL;
CREATE UNIQUE INDEX "users_employee_id_key" ON "users"("employee_id");

-- Add optional employee_id to login_activities
ALTER TABLE "login_activities" ADD COLUMN "employee_id" VARCHAR(64);

