import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';

const prisma = new PrismaClient();

async function runBenchmark() {
  const rowCount = Number(process.env.BENCH_ROWS ?? 100000);
  const benchTenantId = randomUUID();
  const slug = `bench-${benchTenantId.slice(0, 8)}`;

  console.log(`\n=== Logistics SaaS PostgreSQL ${rowCount.toLocaleString()}-Row Benchmark ===`);

  await prisma.tenant.create({
    data: {
      id: benchTenantId,
      name: 'Benchmark Logistics PH',
      slug,
      businessType: 'COURIER',
      status: 'ACTIVE',
    },
  });

  try {
    const insertStart = performance.now();
    await prisma.$executeRawUnsafe(`
      INSERT INTO shipments (
        id, tenant_id, shipment_ref, tracking_number, business_type, shipment_type,
        selected_service, payment_type, status, sender_name, origin_city, receiver_name,
        destination_city, weight_kg, created_at, updated_at
      )
      SELECT
        gen_random_uuid(),
        '${benchTenantId}'::uuid,
        'SHP-BENCH-' || lpad(gs::text, 7, '0'),
        'BENCH-PH-' || lpad(gs::text, 7, '0'),
        'COURIER',
        'PARCEL',
        CASE WHEN gs % 4 = 0 THEN 'EXPRESS'::"ServiceLevel" ELSE 'STANDARD'::"ServiceLevel" END,
        CASE WHEN gs % 2 = 0 THEN 'COD'::"PaymentType" ELSE 'PREPAID'::"PaymentType" END,
        (ARRAY['PENDING_PICKUP','IN_TRANSIT','OUT_FOR_DELIVERY','DELIVERED','DELIVERY_FAILED'])[1 + (gs % 5)]::"ShipmentStatus",
        'Benchmark Sender ' || gs,
        (ARRAY['Makati','Quezon City','Pasig','Taguig'])[1 + (gs % 4)],
        'Benchmark Receiver ' || gs,
        (ARRAY['Cebu City','Davao City','Iloilo City','Baguio'])[1 + (gs % 4)],
        ((gs % 20) + 1)::numeric(10,2),
        NOW() - ((gs % 90) || ' days')::interval - ((gs % 86400) || ' seconds')::interval,
        NOW()
      FROM generate_series(1, ${rowCount}) AS gs
    `);
    const insertMs = performance.now() - insertStart;
    console.log(
      `Inserted ${rowCount.toLocaleString()} shipments in ${insertMs.toFixed(1)} ms (${Math.round((rowCount / insertMs) * 1000).toLocaleString()} rows/sec)`,
    );

    await prisma.$executeRawUnsafe(`ANALYZE shipments;`);

    const queries: Array<{ label: string; sql: string }> = [
      {
        label: '1. Tracking Number Lookup (unique tenant_id + tracking_number)',
        sql: `EXPLAIN (ANALYZE, BUFFERS) SELECT id, status, origin_city, destination_city FROM shipments WHERE tenant_id = '${benchTenantId}'::uuid AND tracking_number = 'BENCH-PH-0050000'`,
      },
      {
        label: '2. Filtered Status Pagination (LIMIT 20 OFFSET 1000)',
        sql: `EXPLAIN (ANALYZE, BUFFERS) SELECT id, tracking_number, status, created_at FROM shipments WHERE tenant_id = '${benchTenantId}'::uuid AND status = 'IN_TRANSIT' ORDER BY created_at DESC LIMIT 20 OFFSET 1000`,
      },
      {
        label: '3. Keyset Cursor Pagination (created_at < cutoff LIMIT 20)',
        sql: `EXPLAIN (ANALYZE, BUFFERS) SELECT id, tracking_number, status, created_at FROM shipments WHERE tenant_id = '${benchTenantId}'::uuid AND created_at < NOW() - INTERVAL '30 days' ORDER BY created_at DESC LIMIT 20`,
      },
      {
        label: '4. Dashboard Status Distribution GROUP BY',
        sql: `EXPLAIN (ANALYZE, BUFFERS) SELECT status, COUNT(*) FROM shipments WHERE tenant_id = '${benchTenantId}'::uuid GROUP BY status`,
      },
      {
        label: '5. Daily Shipment Trend DATE_TRUNC Aggregation',
        sql: `EXPLAIN (ANALYZE, BUFFERS) SELECT DATE_TRUNC('day', created_at) AS bucket, COUNT(*) FROM shipments WHERE tenant_id = '${benchTenantId}'::uuid GROUP BY bucket ORDER BY bucket DESC LIMIT 30`,
      },
    ];

    for (const q of queries) {
      console.log(`\n--- ${q.label} ---`);
      const planRows = await prisma.$queryRawUnsafe<Array<{ 'QUERY PLAN': string }>>(q.sql);
      for (const row of planRows) {
        console.log(row['QUERY PLAN']);
      }
    }
  } finally {
    await prisma.tenant.delete({ where: { id: benchTenantId } });
    await prisma.$disconnect();
    console.log('\nCleaned up benchmark tenant.');
  }
}

runBenchmark().catch((err) => {
  console.error('Benchmark failed:', err);
  process.exit(1);
});
