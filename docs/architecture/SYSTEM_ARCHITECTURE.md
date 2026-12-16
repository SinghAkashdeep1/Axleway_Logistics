# System Architecture

## Overview

The Logistics SaaS Platform is structured as a **modular monolith** backed by a pnpm workspace monorepo:

- **Frontend (`apps/web`)**: React 19, Vite, TypeScript, Tailwind CSS, React Router, Lucide React.
- **API (`apps/api`)**: NestJS 11 with the Fastify adapter, strict TypeScript, Pino structured logging, Swagger/OpenAPI, Prisma ORM, and ioredis.
- **Worker (`apps/worker`)**: Standalone BullMQ background job processor connected to Redis for asynchronous notifications, exports, and audit archiving.
- **Shared Packages (`packages/*`)**:
  - `@logistics/shared-types`: Shared API response, error, pagination, and domain types.
  - `@logistics/validation`: Zod validation schemas shared between client and server.
  - `@logistics/config`: Environment variable validation (`validateEnv`) and shared constants.
  - `@logistics/ui`: Reusable React UI primitives.

## Multi-Tenancy & Security Boundaries

- **Frontend/Backend Boundary**: `apps/web` communicates exclusively with `apps/api` over `/api/v1`. It never accesses PostgreSQL or Redis directly.
- **Tenant Isolation**: Every tenant-owned table includes `tenant_id` (`tenantId`) with foreign-key constraints and composite indexes.
- **Backend Authorization**: `AuthGuard` and `PermissionsGuard` are registered globally on `AppModule`; routes are protected by default unless explicitly marked `@Public()`.

## Observability & Reliability

- Every HTTP request receives or propagates an `x-correlation-id` header.
- Global exception handling (`GlobalHttpExceptionFilter`) normalizes all errors into `ApiErrorResponse`.
- Health and readiness endpoints (`/api/v1/health`, `/api/v1/health/ready`) verify PostgreSQL and Redis connectivity.
