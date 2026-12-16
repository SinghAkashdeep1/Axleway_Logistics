# Security Audit Report

## 1. Controls Verified in Codebase

- **Authentication & Sessions**: HTTP-only cookies, refresh token rotation, session revocation on logout and tenant suspension, `bcryptjs` password hashing.
- **CSRF & CORS**: Double-submit `lf_csrf_token` / `x-csrf-token` validation on mutating cookie-authenticated requests; strict `CORS_ORIGINS` allowlist in `apps/api/src/main.ts`.
- **Authorization & Tenant Isolation**: Global `AuthGuard`, `PlatformAdminGuard`, `PermissionsGuard`, `LocationGuard`, `PrismaService.withTenant(...)` setting `app.current_tenant_id`, and PostgreSQL Row-Level Security (`ENABLE ROW LEVEL SECURITY`) policies on tenant-owned tables.
- **Input & Upload Validation**: Global `ValidationPipe` (`whitelist: true, forbidNonWhitelisted: true, transform: true`), Fastify `bodyLimit: 2MB`, `@fastify/multipart` `10MB` file limit.
- **Payment Webhooks**: HMAC-SHA256 signature verification (`timingSafeEqual`) in `PaymentAdapterService` and idempotent transaction processing.
- **Audit Trail Integrity**: PostgreSQL trigger `trg_audit_logs_immutable` (`BEFORE UPDATE OR DELETE ON "audit_logs"`) prevents tampering with `audit_logs`.
- **Hardening Applied in Phase 11**:
  - Enabled `app.enableShutdownHooks()` in `apps/api/src/main.ts`.
  - Gated Swagger `/api/docs` off by default when `NODE_ENV=production`.

## 2. Automated Dependency Audit (`pnpm audit --prod`)

`pnpm audit --prod` reported **6 high** advisories (0 critical):

1. `xlsx@0.18.5` (`apps/api`, `apps/worker`): Prototype Pollution (`GHSA-4r6h-8v6p-xvw6`) and ReDoS (`GHSA-5pgg-2g8v-p4x9`). No patched version exists on npm for `xlsx`; mitigated by `10MB` upload limits and background worker isolation, with recommended future migration to `exceljs`.
2. `effect@3.21.0` (transitive via `prisma@6.19.3`): ReDoS (`GHSA-7589-6fvf-x4pw`).
3. `ws@8.21.3` (transitive via `socket.io-client@4.8.4` in `apps/web`): Memory exhaustion DoS (`GHSA-37g9-w4hg-h9qr`).

## 3. Residual Risks & Recommendations

- Rotate `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `PAYMENT_WEBHOOK_SECRET` via a secrets manager (AWS Secrets Manager / Vault) before go-live.
- Enforce TLS termination at the load balancer / Nginx ingress.
