# Production Deployment Guide

## 1. Architecture Components

- **Web (`apps/web`)**: React 19 + Vite static bundle served via Nginx (`infrastructure/docker/Dockerfile.web`).
- **API (`apps/api`)**: NestJS 11 + Fastify (`infrastructure/docker/Dockerfile.api`), listening on port `4000`, prefix `/api/v1`.
- **Worker (`apps/worker`)**: BullMQ background processor (`infrastructure/docker/Dockerfile.worker`) handling `logistics.notifications`, `logistics.bulk-imports`, and `logistics.exports`.
- **Data Stores**: PostgreSQL 16+ (with Row-Level Security policies) and Redis 7+.

## 2. Required Production Environment Variables

- `NODE_ENV=production`
- `DATABASE_URL` (PostgreSQL connection string with SSL enabled in production)
- `REDIS_URL`
- `JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET` (minimum 32-byte cryptographically random secrets)
- `PAYMENT_WEBHOOK_SECRET` (HMAC-SHA256 secret for payment provider callbacks)
- `CORS_ORIGINS` (comma-separated allowed HTTPS origins)
- `EXPORT_DIR` (persistent volume path for generated CSV/XLSX exports)
- `ENABLE_SWAGGER=false` (Swagger `/api/docs` is disabled automatically when `NODE_ENV=production` unless explicitly enabled)

## 3. Deployment Steps

1. Build and start infrastructure via `docker compose -f infrastructure/docker/docker-compose.prod.yml up -d --build`.
2. Run database migrations before routing traffic:
   ```bash
   pnpm db:migrate:deploy
   ```
3. Verify API health and readiness endpoints:
   - `GET /api/v1/health`
   - `GET /api/v1/health/ready`
4. Verify worker connectivity to Redis and PostgreSQL via container logs.

## 4. Rollback Procedure

1. Roll back application containers to the previous immutable image tag.
2. Never run `prisma migrate reset` in production. If a schema change must be reverted, apply a forward-fix SQL migration.
