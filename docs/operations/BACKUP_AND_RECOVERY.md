# Backup and Recovery Procedures

## 1. PostgreSQL Backup Strategy

- **Automated Daily Snapshots**: Take consistent logical or volume snapshots (`pg_dump --format=custom --no-owner` or managed RDS/CloudSQL snapshots) with at least 30 days retention.
- **Point-in-Time Recovery (PITR)**: Enable WAL archiving (`archive_mode = on`) in production to support recovery to any timestamp within the retention window.

## 2. Manual Logical Backup & Restore Commands

```bash
# Backup
pg_dump "$DATABASE_URL" --format=custom --file="logistics_saas_$(date +%Y%m%d_%H%M%S).dump"

# Restore into clean database
pg_restore --dbname="$TARGET_DATABASE_URL" --no-owner --role=postgres logistics_saas_YYYYMMDD_HHMMSS.dump
```

## 3. Redis Persistence

- Production `docker-compose.prod.yml` enables `appendonly yes` (`AOF`).
- Note: Redis holds ephemeral session caches, rate-limit counters, analytics caches, and active BullMQ job state. Persistent business state resides in PostgreSQL.

## 4. Recovery Verification

- Test restores monthly against an isolated staging database and verify row counts on `tenants`, `shipments`, `shipment_invoices`, and `audit_logs`.
