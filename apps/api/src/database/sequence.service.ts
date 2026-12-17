import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

@Injectable()
export class SequenceService {
  /**
   * Atomically increments and returns the next sequence number for a tenant
   * using PostgreSQL's ON CONFLICT DO UPDATE row-level lock inside a transaction.
   */
  async nextSequence(
    tx: Prisma.TransactionClient,
    tenantId: string,
    sequenceKey:
      | 'BOOKING'
      | 'SHIPMENT'
      | 'PICKUP'
      | 'INVOICE'
      | 'SETTLEMENT'
      | 'TICKET'
      | 'EMPLOYEE',
  ): Promise<number> {
    const rows = await tx.$queryRaw<Array<{ current_value: number }>>(
      Prisma.sql`
        INSERT INTO "tenant_sequences" ("tenant_id", "sequence_key", "current_value")
        VALUES (${tenantId}::uuid, ${sequenceKey}, 1)
        ON CONFLICT ("tenant_id", "sequence_key")
        DO UPDATE SET "current_value" = "tenant_sequences"."current_value" + 1
        RETURNING "current_value"
      `,
    );
    return Number(rows[0]?.current_value ?? 1);
  }

  formatBookingRef(seq: number): string {
    const year = new Date().getFullYear();
    return `BK-${year}-${String(seq).padStart(6, '0')}`;
  }

  formatPickupRef(seq: number): string {
    const year = new Date().getFullYear();
    return `PU-${year}-${String(seq).padStart(6, '0')}`;
  }

  formatShipmentRef(seq: number): string {
    const year = new Date().getFullYear();
    return `SHP-${year}-${String(seq).padStart(6, '0')}`;
  }

  formatTrackingNumber(prefix: string, seq: number): string {
    const year = new Date().getFullYear();
    const cleanPrefix =
      prefix
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9-]/g, '') || 'LKF-PH';
    return `${cleanPrefix}-${year}-${String(seq).padStart(6, '0')}`;
  }

  formatInvoiceNumber(seq: number): string {
    const year = new Date().getFullYear();
    return `INV-${year}-${String(seq).padStart(6, '0')}`;
  }

  formatSettlementRef(seq: number): string {
    const year = new Date().getFullYear();
    return `STL-${year}-${String(seq).padStart(6, '0')}`;
  }

  formatTicketRef(seq: number): string {
    const year = new Date().getFullYear();
    return `TKT-${year}-${String(seq).padStart(6, '0')}`;
  }

  formatEmployeeId(tenantSlug: string | null | undefined, seq: number): string {
    const clean = (tenantSlug || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
    const prefix = clean.slice(0, 3) || 'EMP';
    return `${prefix}-${String(seq).padStart(4, '0')}`;
  }
}
