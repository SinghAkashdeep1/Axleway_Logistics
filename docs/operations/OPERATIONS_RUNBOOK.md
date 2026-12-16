# Operations Runbook

## 1. Health & Readiness Monitoring

- **Liveness**: `GET /api/v1/health`
- **Readiness**: `GET /api/v1/health/ready` (verifies PostgreSQL and Redis connectivity).
- Configure load balancer / Kubernetes probes against `/api/v1/health/ready`.

## 2. Background Job Queues (BullMQ)

- `logistics.notifications`: Exponential backoff (5 attempts, 2s base delay). Exhausted jobs transition `NotificationLog.status` to `DEAD_LETTER` for operator inspection.
- `logistics.bulk-imports`: Processes CSV/XLSX shipment imports and logs row-level validation errors in `BulkImportError`.
- `logistics.exports`: Generates CSV/XLSX files into `EXPORT_DIR` and updates `ExportJob.status` (`PENDING` -> `PROCESSING` -> `COMPLETED` / `FAILED`).

## 3. Incident Triage

1. **API 5xx / Latency Spike**: Check structured JSON Pino logs by `correlationId`, PostgreSQL active connections (`pg_stat_activity`), and Redis memory/latency.
2. **Notification Failures**: Query `GET /api/v1/notifications/logs?status=DEAD_LETTER` to inspect `failureReason` and provider outages.
3. **Tenant Security Incident**: Suspend tenant via Super Admin (`PATCH /api/v1/super-admin/tenants/:id/status` with `SUSPENDED`), which immediately revokes all active `UserSession` records for that tenant.
