# Load & Large-Data Benchmark Report

## 1. Environment & Methodology

- **Database**: Local PostgreSQL 18.6 (single-node developer workstation)
- **Script**: `infrastructure/database/benchmark-100k.ts`
- **Dataset**: **100,000 synthetic Philippine shipments** inserted into an isolated benchmark tenant via `generate_series(1, 100000)`, followed by `ANALYZE shipments;`.

## 2. Measured Results (100,000 Rows, Post-Index Tuning)

| Workload                                         | Plan Type                                                  | Execution Time             | Buffers                |
| :----------------------------------------------- | :--------------------------------------------------------- | :------------------------- | :--------------------- |
| Bulk Insert (100k rows)                          | `INSERT ... SELECT`                                        | 4,932.6 ms (20,273 rows/s) | —                      |
| Tracking Number Lookup                           | `Index Scan` (`shipments_tenant_id_tracking_number_key`)   | **0.028 ms**               | 4 shared hit           |
| Filtered Status Pagination (`OFFSET 1000`)       | `Index Scan` (`shipments_tenant_id_status_created_at_idx`) | **0.750 ms**               | 1,033 shared hit       |
| Keyset Cursor Pagination (`created_at < cutoff`) | `Index Scan` (`shipments_tenant_id_created_at_idx`)        | **0.050 ms**               | 26 shared hit          |
| Dashboard Status `GROUP BY` (100k rows)          | `Parallel Seq Scan` + `HashAggregate`                      | **30.666 ms**              | 5,749 hit / 1,410 read |
| Daily Trend `DATE_TRUNC` (100k rows)             | `Parallel Seq Scan` + `GroupAggregate`                     | **26.141 ms**              | 7,215 shared hit       |

## 3. Infrastructure Limitations & 1M–5M Scale Notes

- Benchmarks above were executed on a single-node local PostgreSQL instance at 100,000 rows.
- 1M and 5M multi-tenant load tests (plus sustained HTTP concurrency via k6/Artillery and Playwright E2E) were **not** executed on this local workstation and must be run in a staging environment with production-equivalent CPU, IOPS, PgBouncer connection pooling, and read replicas before claiming 5M-row SLA compliance.
- At 5M+ rows, monthly range partitioning on `shipment_events` and `shipments` (by `created_at`) and read-replica routing for `ReportsService` are recommended.
