import {
  BadRequestException,
  Injectable,
  NotFoundException,
  type OnModuleDestroy,
} from '@nestjs/common';
import { BulkImportStatus, Prisma } from '@prisma/client';
import { Queue } from 'bullmq';
import * as XLSX from 'xlsx';
import { PrismaService } from '../../database/prisma.service';
import { RedisService } from '../../redis/redis.service';

export const BULK_IMPORT_QUEUE = 'logistics.bulk-imports';

export const SHIPMENT_IMPORT_FIELDS = [
  'senderName',
  'senderPhone',
  'pickupAddress',
  'originCity',
  'originState',
  'originPostalCode',
  'receiverName',
  'receiverPhone',
  'destinationAddress',
  'destinationCity',
  'destinationState',
  'destinationPostalCode',
  'parcelDescription',
  'weightLbs',
  'packageQuantity',
  'paymentType',
  'codAmountUsd',
] as const;

@Injectable()
export class BulkImportsService implements OnModuleDestroy {
  private readonly queue: Queue;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {
    this.queue = new Queue(BULK_IMPORT_QUEUE, {
      connection: this.redis.getClient().duplicate({ maxRetriesPerRequest: null }),
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.queue.close();
  }

  parseSpreadsheet(
    buffer: Buffer,
    fileName: string,
  ): {
    headers: string[];
    rows: Array<Record<string, unknown>>;
  } {
    const lower = fileName.toLowerCase();
    if (!lower.endsWith('.csv') && !lower.endsWith('.xlsx') && !lower.endsWith('.xls')) {
      throw new BadRequestException({
        code: 'INVALID_FILE_TYPE',
        message: 'Only .csv, .xlsx, and .xls files are supported',
      });
    }

    const workbook = XLSX.read(buffer, { type: 'buffer' });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      throw new BadRequestException({
        code: 'EMPTY_WORKBOOK',
        message: 'Uploaded spreadsheet contains no sheets',
      });
    }

    const sheet = workbook.Sheets[firstSheetName];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
    if (rows.length === 0) {
      throw new BadRequestException({
        code: 'EMPTY_SPREADSHEET',
        message: 'Uploaded file contains no data rows',
      });
    }

    const headers = Object.keys(rows[0] ?? {});
    return { headers, rows };
  }

  suggestMapping(headers: string[]): Record<string, string> {
    const mapping: Record<string, string> = {};
    for (const field of SHIPMENT_IMPORT_FIELDS) {
      const exact = headers.find((h) => h.toLowerCase() === field.toLowerCase());
      if (exact) {
        mapping[field] = exact;
      }
    }
    return mapping;
  }

  async previewFile(buffer: Buffer, fileName: string) {
    const { headers, rows } = this.parseSpreadsheet(buffer, fileName);
    const suggestedMapping = this.suggestMapping(headers);
    return {
      fileName,
      totalRows: rows.length,
      headers,
      suggestedMapping,
      previewRows: rows.slice(0, 5),
    };
  }

  async createImportJob(
    tenantId: string,
    actorUserId: string,
    fileName: string,
    buffer: Buffer,
    columnMapping: Record<string, string>,
  ) {
    const { rows } = this.parseSpreadsheet(buffer, fileName);

    const jobRecord = await this.prisma.withTenant(tenantId, async (tx) =>
      tx.bulkImportJob.create({
        data: {
          tenantId,
          createdById: actorUserId,
          fileName,
          status: BulkImportStatus.QUEUED,
          totalRows: rows.length,
          columnMapping: columnMapping as Prisma.InputJsonValue,
        },
      }),
    );

    await this.queue.add(
      'process-shipment-import',
      {
        jobId: jobRecord.id,
        tenantId,
        actorUserId,
        columnMapping,
        rows,
      },
      {
        attempts: 2,
        removeOnComplete: 100,
      },
    );

    return jobRecord;
  }

  async listJobs(tenantId: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.bulkImportJob.findMany({
        where: { tenantId },
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
    );
  }

  async getJobDetail(tenantId: string, jobId: string) {
    const job = await this.prisma.withTenant(tenantId, (tx) =>
      tx.bulkImportJob.findFirst({
        where: { id: jobId, tenantId },
        include: {
          errors: {
            orderBy: { rowNumber: 'asc' },
            take: 100,
          },
        },
      }),
    );
    if (!job) {
      throw new NotFoundException({
        code: 'IMPORT_JOB_NOT_FOUND',
        message: 'Import job not found',
      });
    }
    return job;
  }
}
