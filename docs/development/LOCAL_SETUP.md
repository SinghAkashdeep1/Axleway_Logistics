# Local Setup Guide

## Prerequisites

- Node.js `>= 22.0.0`
- pnpm `>= 9.0.0`
- PostgreSQL 17+ and Redis 7+ (or Docker + Docker Compose)

## Setup Steps

1. **Install dependencies**:

   ```bash
   pnpm install
   ```

2. **Configure environment variables**:

   ```bash
   cp .env.example .env
   ```

   Update `DATABASE_URL`, `REDIS_URL`, `JWT_ACCESS_SECRET`, and `JWT_REFRESH_SECRET` in `.env` for your local environment.

3. **Start infrastructure (optional via Docker)**:

   ```bash
   pnpm docker:up
   ```

4. **Generate Prisma client, run migrations, and seed**:

   ```bash
   pnpm db:generate
   pnpm db:migrate
   pnpm db:seed
   ```

5. **Run services**:
   - API: `pnpm dev:api` (http://localhost:4000/api/v1/health, Swagger: http://localhost:4000/api/docs)
   - Web: `pnpm dev:web` (http://localhost:5173)
   - Worker: `pnpm dev:worker`
   - Or all together: `pnpm dev`

6. **Verify quality gates**:
   ```bash
   pnpm typecheck
   pnpm lint
   pnpm build
   pnpm test
   ```
