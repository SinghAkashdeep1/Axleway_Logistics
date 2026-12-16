import { Worker, type Job } from 'bullmq';
import { Prisma, PrismaClient } from '@prisma/client';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import Redis from 'ioredis';
import nodemailer, { type Transporter } from 'nodemailer';
import pino from 'pino';
import * as XLSX from 'xlsx';
import {
  getDefaultFromEmail,
  getSmtpTransportConfig,
  isSendGridConfigured,
  sendSendGridEmail,
  validateEnv,
} from '@logistics/config';
import { QUEUE_NAMES } from './queues.js';

const logger = pino({
  level: process.env.LOG_LEVEL ?? 'info',
  base: { service: 'logistics-worker' },
  timestamp: pino.stdTimeFunctions.isoTime,
});

interface BulkImportJobPayload {
  jobId: string;
  tenantId: string;
  actorUserId: string;
  columnMapping: Record<string, string>;
  rows: Array<Record<string, unknown>>;
}

let cachedTransporter: Transporter | null = null;

function getSmtpTransporter(): Transporter | null {
  const smtpConfig = getSmtpTransportConfig();
  if (!smtpConfig) return null;
  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport(smtpConfig);
  }
  return cachedTransporter;
}

async function startWorker(): Promise<void> {
  const env = validateEnv(process.env as Record<string, unknown>);
  const prisma = new PrismaClient();
  await prisma.$connect();

  const connection = new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: null,
  });

  await connection.ping();
  logger.info('Connected to Redis and PostgreSQL for BullMQ worker');

  const notificationWorker = new Worker<{ logId?: string; tenantId?: string }>(
    QUEUE_NAMES.NOTIFICATIONS,
    async (job: Job<{ logId?: string; tenantId?: string }>) => {
      const { logId, tenantId } = job.data ?? {};
      const attemptNumber = (job.attemptsMade ?? 0) + 1;
      logger.info(
        { jobId: job.id, name: job.name, logId, attemptNumber },
        'Processing notification job',
      );

      if (!logId || !tenantId) {
        return { processed: true, skipped: true };
      }

      const log = await prisma.notificationLog.findFirst({
        where: { id: logId, tenantId },
      });
      if (!log) {
        return { processed: true, notFound: true };
      }

      try {
        // Validate recipient format per channel before delivery
        if (log.channel === 'EMAIL' && !log.recipient.includes('@')) {
          throw new Error(`Invalid email recipient: ${log.recipient}`);
        }
        if (
          (log.channel === 'SMS' || log.channel === 'WHATSAPP') &&
          log.recipient.trim().length < 7
        ) {
          throw new Error(`Invalid phone recipient: ${log.recipient}`);
        }

        let providerRef = `${log.channel}-${job.id ?? log.id}`;
        if (log.channel === 'EMAIL') {
          if (isSendGridConfigured()) {
            const sgResult = await sendSendGridEmail({
              to: log.recipient,
              subject: log.subject || 'Logistics Notification',
              text: log.renderedBody,
            });
            providerRef = sgResult.messageId.slice(0, 140);
          } else {
            const transporter = getSmtpTransporter();
            if (transporter) {
              const info = await transporter.sendMail({
                from: getDefaultFromEmail(),
                to: log.recipient,
                subject: log.subject || 'Logistics Notification',
                text: log.renderedBody,
              });
              providerRef = (info.messageId || providerRef).slice(0, 140);
            } else if (env.NODE_ENV === 'production') {
              throw new Error(
                'Neither SENDGRID_API_KEY nor SMTP_HOST is configured for production EMAIL delivery',
              );
            } else {
              logger.warn(
                { logId: log.id, recipient: log.recipient },
                'SENDGRID_API_KEY and SMTP_HOST not set; simulating EMAIL delivery in non-production',
              );
              providerRef = `SIMULATED-${providerRef}`.slice(0, 140);
            }
          }
        } else if (env.NODE_ENV === 'production') {
          throw new Error(`${log.channel} provider is not configured for production delivery`);
        }
        await prisma.notificationLog.update({
          where: { id: log.id },
          data: {
            status: 'SENT',
            attempt: attemptNumber,
            providerRef,
            failureReason: null,
            sentAt: new Date(),
          },
        });
        return { processed: true, providerRef };
      } catch (err) {
        const reason =
          err instanceof Error ? err.message.slice(0, 480) : 'Notification delivery failed';
        const isDeadLetter = attemptNumber >= (job.opts.attempts ?? log.maxAttempts);
        await prisma.notificationLog.update({
          where: { id: log.id },
          data: {
            status: isDeadLetter ? 'DEAD_LETTER' : 'FAILED',
            attempt: attemptNumber,
            failureReason: reason,
          },
        });
        throw err;
      }
    },
    { connection, concurrency: env.WORKER_CONCURRENCY },
  );

  const bulkImportWorker = new Worker<BulkImportJobPayload>(
    QUEUE_NAMES.BULK_IMPORTS,
    async (job: Job<BulkImportJobPayload>) => {
      const { jobId, tenantId, actorUserId, columnMapping, rows } = job.data;
      logger.info({ jobId, tenantId, totalRows: rows.length }, 'Starting bulk shipment import');

      await prisma.bulkImportJob.update({
        where: { id: jobId },
        data: { status: 'PROCESSING' },
      });

      const setting = await prisma.tenantOperationalSetting.findUnique({ where: { tenantId } });
      const prefix = setting?.waybillPrefix ?? 'AXL-US';

      let successCount = 0;
      let errorCount = 0;

      for (let idx = 0; idx < rows.length; idx++) {
        const rawRow = rows[idx] ?? {};
        const rowNumber = idx + 1;
        const getVal = (field: string) => {
          const col = columnMapping[field] || field;
          return String(rawRow[col] ?? '').trim();
        };

        try {
          const senderName = getVal('senderName');
          const receiverName = getVal('receiverName');
          const originCity = getVal('originCity');
          const destinationCity = getVal('destinationCity');
          const weightLbs = Number(getVal('weightLbs') || getVal('weightKg') || 1);

          if (!senderName || !receiverName || !originCity || !destinationCity) {
            throw new Error(
              'Missing required fields: senderName, receiverName, originCity, destinationCity',
            );
          }
          if (Number.isNaN(weightLbs) || weightLbs <= 0) {
            throw new Error('weightLbs must be a positive number');
          }

          const paymentTypeRaw = getVal('paymentType').toUpperCase();
          const paymentType =
            paymentTypeRaw === 'COD' ? 'COD' : paymentTypeRaw === 'CREDIT' ? 'CREDIT' : 'PREPAID';
          const codAmountUsd =
            paymentType === 'COD'
              ? Number(getVal('codAmountUsd') || getVal('codAmountPhp') || 0)
              : 0;

          await prisma.$transaction(async (tx) => {
            const seqRows = await tx.$queryRaw<Array<{ current_value: number }>>(
              Prisma.sql`
                INSERT INTO "tenant_sequences" ("tenant_id", "sequence_key", "current_value")
                VALUES (${tenantId}::uuid, 'SHIPMENT', 1)
                ON CONFLICT ("tenant_id", "sequence_key")
                DO UPDATE SET "current_value" = "tenant_sequences"."current_value" + 1
                RETURNING "current_value"
              `,
            );
            const seq = Number(seqRows[0]?.current_value ?? 1);
            const year = new Date().getFullYear();
            const shipmentRef = `SHP-${year}-${String(seq).padStart(6, '0')}`;
            const trackingNumber = `${prefix}-${year}-${String(seq).padStart(6, '0')}`;

            const shipment = await tx.shipment.create({
              data: {
                tenantId,
                shipmentRef,
                trackingNumber,
                shipmentType: 'PARCEL',
                selectedService: 'STANDARD',
                paymentType,
                status: 'PENDING_PICKUP',
                customerName: senderName,
                senderName,
                senderPhone: getVal('senderPhone') || '+10000000000',
                pickupAddress: getVal('pickupAddress') || originCity,
                originCity,
                originState: getVal('originState') || 'New York',
                originPostalCode: getVal('originPostalCode') || '10001',
                receiverName,
                receiverPhone: getVal('receiverPhone') || '+10000000000',
                destinationAddress: getVal('destinationAddress') || destinationCity,
                destinationCity,
                destinationState: getVal('destinationState') || 'New York',
                destinationPostalCode: getVal('destinationPostalCode') || '10001',
                parcelDescription: getVal('parcelDescription') || 'Imported Parcel',
                weightLbs,
                packageQuantity: Math.max(1, Number(getVal('packageQuantity') || 1)),
                codAmountUsd,
              },
            });

            await tx.shipmentEvent.create({
              data: {
                tenantId,
                shipmentId: shipment.id,
                status: 'PENDING_PICKUP',
                location: originCity,
                description: 'Created via bulk import',
                actorUserId,
              },
            });
          });

          successCount++;
        } catch (err) {
          errorCount++;
          await prisma.bulkImportRowError.create({
            data: {
              jobId,
              rowNumber,
              rawRow: rawRow as Prisma.InputJsonValue,
              errorMessage:
                err instanceof Error ? err.message.slice(0, 480) : 'Row validation failed',
            },
          });
        }
      }

      await prisma.bulkImportJob.update({
        where: { id: jobId },
        data: {
          status: 'COMPLETED',
          processedRows: rows.length,
          successCount,
          errorCount,
          completedAt: new Date(),
          summary: {
            totalRows: rows.length,
            successCount,
            errorCount,
          },
        },
      });

      logger.info({ jobId, successCount, errorCount }, 'Completed bulk shipment import');
      return { successCount, errorCount };
    },
    { connection, concurrency: 2 },
  );

  const exportWorker = new Worker<{
    exportJobId: string;
    tenantId: string;
    reportType: string;
    format: 'CSV' | 'XLSX';
    filters?: Record<string, string | undefined>;
  }>(
    QUEUE_NAMES.EXPORTS,
    async (job) => {
      const { exportJobId, tenantId, reportType, format, filters } = job.data;
      logger.info({ exportJobId, tenantId, reportType, format }, 'Starting async report export');

      await prisma.exportJob.update({
        where: { id: exportJobId },
        data: { status: 'PROCESSING' },
      });

      try {
        const createdAtFilter =
          filters?.dateFrom || filters?.dateTo
            ? {
                ...(filters.dateFrom ? { gte: new Date(filters.dateFrom) } : {}),
                ...(filters.dateTo ? { lte: new Date(`${filters.dateTo}T23:59:59.999Z`) } : {}),
              }
            : undefined;

        let rows: Array<Record<string, unknown>> = [];
        if (reportType === 'COD') {
          const codRows = await prisma.codRecord.findMany({
            where: {
              tenantId,
              ...(createdAtFilter ? { createdAt: createdAtFilter } : {}),
            },
            orderBy: { createdAt: 'desc' },
            take: 10000,
          });
          rows = codRows.map((r) => ({
            id: r.id,
            shipmentId: r.shipmentId,
            codAmountUsd: Number(r.codAmountUsd),
            collectedAmountUsd: Number(r.collectedAmountUsd),
            status: r.status,
            createdAt: r.createdAt.toISOString(),
          }));
        } else if (reportType === 'SUBSCRIPTIONS') {
          const subRows = await prisma.subscriptionInvoice.findMany({
            where: {
              tenantId,
              ...(createdAtFilter ? { createdAt: createdAtFilter } : {}),
            },
            orderBy: { createdAt: 'desc' },
            take: 10000,
          });
          rows = subRows.map((s) => ({
            invoiceNumber: s.invoiceNumber,
            planName: s.planName,
            amountUsd: Number(s.amountUsd),
            currency: s.currency,
            status: s.status,
            periodStart: s.periodStart.toISOString(),
            periodEnd: s.periodEnd.toISOString(),
          }));
        } else if (reportType === 'DELIVERIES') {
          const attempts = await prisma.deliveryAttempt.findMany({
            where: {
              tenantId,
              ...(createdAtFilter ? { attemptedAt: createdAtFilter } : {}),
            },
            orderBy: { attemptedAt: 'desc' },
            take: 10000,
            include: {
              shipment: { select: { trackingNumber: true, receiverName: true, destinationCity: true } },
              agent: { select: { agentCode: true, fullName: true } },
            },
          });
          rows = attempts.map((a) => ({
            trackingNumber: a.shipment.trackingNumber,
            receiverName: a.shipment.receiverName,
            destinationCity: a.shipment.destinationCity,
            agent: a.agent ? `${a.agent.agentCode} (${a.agent.fullName})` : 'Unassigned',
            attemptNumber: a.attemptNumber,
            outcome: a.outcome,
            failureReason: a.failureReason ?? '',
            attemptedAt: a.attemptedAt.toISOString(),
          }));
        } else {
          const returnStatuses = [
            'RETURN_INITIATED',
            'RETURNING_TO_ORIGIN',
            'RTO',
            'RETURNED_TO_SENDER',
          ];
          const shipments = await prisma.shipment.findMany({
            where: {
              tenantId,
              ...(filters?.branchId ? { branchId: filters.branchId } : {}),
              ...(filters?.hubId ? { hubId: filters.hubId } : {}),
              ...(filters?.customerId ? { customerId: filters.customerId } : {}),
              ...(createdAtFilter ? { createdAt: createdAtFilter } : {}),
              ...(reportType === 'RETURNS'
                ? { status: { in: returnStatuses as never[] } }
                : filters?.status
                  ? { status: filters.status as never }
                  : {}),
            },
            orderBy: { createdAt: 'desc' },
            take: 10000,
            select: {
              shipmentRef: true,
              trackingNumber: true,
              status: true,
              selectedService: true,
              paymentType: true,
              originCity: true,
              destinationCity: true,
              weightLbs: true,
              codAmountUsd: true,
              createdAt: true,
            },
          });
          rows = shipments.map((s) => ({
            shipmentRef: s.shipmentRef ?? '',
            trackingNumber: s.trackingNumber,
            status: s.status,
            service: s.selectedService,
            paymentType: s.paymentType,
            originCity: s.originCity,
            destinationCity: s.destinationCity,
            weightLbs: Number(s.weightLbs),
            codAmountUsd: Number(s.codAmountUsd),
            createdAt: s.createdAt.toISOString(),
          }));
        }

        const exportDir = process.env.EXPORT_DIR || '/tmp/logistics-exports';
        await mkdir(exportDir, { recursive: true });
        const ext = format === 'XLSX' ? 'xlsx' : 'csv';
        const fileName = `${reportType.toLowerCase()}-${exportJobId}.${ext}`;
        const storagePath = path.join(exportDir, fileName);

        const sheet = XLSX.utils.json_to_sheet(rows);
        if (format === 'XLSX') {
          const wb = XLSX.utils.book_new();
          XLSX.utils.book_append_sheet(wb, sheet, reportType);
          const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
          await writeFile(storagePath, buf);
        } else {
          const csv = XLSX.utils.sheet_to_csv(sheet);
          await writeFile(storagePath, csv, 'utf8');
        }

        await prisma.exportJob.update({
          where: { id: exportJobId },
          data: {
            status: 'COMPLETED',
            rowCount: rows.length,
            fileName,
            storagePath,
            completedAt: new Date(),
          },
        });

        return { rowCount: rows.length, fileName };
      } catch (err) {
        await prisma.exportJob.update({
          where: { id: exportJobId },
          data: {
            status: 'FAILED',
            errorMessage: err instanceof Error ? err.message.slice(0, 480) : 'Export failed',
          },
        });
        throw err;
      }
    },
    { connection, concurrency: 2 },
  );

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Shutting down worker gracefully');
    await Promise.all([notificationWorker.close(), bulkImportWorker.close(), exportWorker.close()]);
    await connection.quit();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  logger.info('BullMQ worker started');
}

startWorker().catch((err) => {
  logger.error({ err: err instanceof Error ? err.message : String(err) }, 'Worker startup failed');
  process.exit(1);
});
