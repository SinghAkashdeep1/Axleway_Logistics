# Performance Audit Report

## 1. Database Query & Index Findings

Using `EXPLAIN (ANALYZE, BUFFERS)` against a 100,000-row synthetic `shipments` dataset in PostgreSQL 18.6:

- **Issue Identified**: Keyset cursor pagination (`WHERE tenant_id = $1 AND created_at < $2 ORDER BY created_at DESC LIMIT 20`) initially triggered a `Parallel Seq Scan` + `Sort` taking **33.826 ms** (3,644 shared buffers).
- **Fix Applied**: Added composite indexes `@@index([tenantId, createdAt(sort: Desc)])` and `@@index([tenantId, customerId, createdAt(sort: Desc)])` in migration `20261210110000_add_shipment_tenant_created_indexes`.
- **Measured Result**: Keyset cursor pagination now uses `Index Scan using shipments_tenant_id_created_at_idx` in **0.050 ms** (26 shared buffers) — a **676x speedup**.

## 2. Caching & Asynchronous Processing

- `ReportsService.getCompanyAnalytics` executes DB-level `count`, `groupBy`, `aggregate`, and `DATE_TRUNC` queries and caches results in Redis (`EX 60`) keyed by `(tenantId, filterHash)`.
- Heavy CSV/XLSX exports, bulk shipment imports, and multi-channel notifications execute asynchronously via BullMQ (`apps/worker`), keeping HTTP request latency low.

## 3. Frontend Bundle Optimization

- **Issue Identified**: Vite production build produced a single `844.65 kB` JS chunk exceeding the `500 kB` threshold.
- **Fix Applied**: Configured `manualChunks` in `apps/web/vite.config.ts` (`vendor-react`, `vendor-motion`, `vendor-icons`, `vendor-socket`) to split vendor dependencies into parallel cacheable chunks.
