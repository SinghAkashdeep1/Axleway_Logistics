import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InAppNotificationSeverity, PaymentType, Prisma, ShipmentStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { SequenceService } from '../../database/sequence.service';
import { NotificationsService } from '../notifications/notifications.service';
import type {
  BulkShipmentActionDto,
  CreateShipmentDto,
  UpdateShipmentDto,
} from './dto/shipment.dto';

const CANCELLABLE_STATUSES = new Set<ShipmentStatus>([
  ShipmentStatus.PENDING_PICKUP,
  ShipmentStatus.IN_TRANSIT,
]);

export interface ShipmentListQuery {
  page?: number;
  limit?: number;
  search?: string;
  status?: ShipmentStatus;
  dateFrom?: string;
  dateTo?: string;
  customerName?: string;
  branchId?: string;
  hubId?: string;
  sortBy?: 'createdAt' | 'status' | 'trackingNumber';
  sortOrder?: 'asc' | 'desc';
}

@Injectable()
export class ShipmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sequenceService: SequenceService,
    @Optional() private readonly notificationsService?: NotificationsService,
  ) {}

  private buildWhere(tenantId: string, query: ShipmentListQuery): Prisma.ShipmentWhereInput {
    return {
      tenantId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.branchId ? { branchId: query.branchId } : {}),
      ...(query.hubId ? { hubId: query.hubId } : {}),
      ...(query.customerName
        ? { customerName: { contains: query.customerName, mode: 'insensitive' } }
        : {}),
      ...(query.dateFrom || query.dateTo
        ? {
            createdAt: {
              ...(query.dateFrom ? { gte: new Date(query.dateFrom) } : {}),
              ...(query.dateTo ? { lte: new Date(query.dateTo) } : {}),
            },
          }
        : {}),
      ...(query.search
        ? {
            OR: [
              { trackingNumber: { contains: query.search, mode: 'insensitive' } },
              { shipmentRef: { contains: query.search, mode: 'insensitive' } },
              { senderName: { contains: query.search, mode: 'insensitive' } },
              { receiverName: { contains: query.search, mode: 'insensitive' } },
              { destinationCity: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
  }

  async listShipments(tenantId: string, query: ShipmentListQuery) {
    const page = Math.max(query.page ?? 1, 1);
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 100);
    const where = this.buildWhere(tenantId, query);
    const sortBy = query.sortBy ?? 'createdAt';
    const sortOrder = query.sortOrder ?? 'desc';

    return this.prisma.withTenant(tenantId, async (tx) => {
      const [items, total] = await Promise.all([
        tx.shipment.findMany({
          where,
          skip: (page - 1) * limit,
          take: limit,
          orderBy: { [sortBy]: sortOrder },
        }),
        tx.shipment.count({ where }),
      ]);

      return { items, total, page, limit, totalPages: Math.ceil(total / limit) };
    });
  }

  async exportShipmentsCsv(tenantId: string, query: ShipmentListQuery): Promise<string> {
    const where = this.buildWhere(tenantId, query);
    const rows = await this.prisma.withTenant(tenantId, (tx) =>
      tx.shipment.findMany({
        where,
        take: 5000,
        orderBy: { createdAt: 'desc' },
      }),
    );

    const header = [
      'ShipmentRef',
      'TrackingNumber',
      'Status',
      'Service',
      'PaymentType',
      'CodAmountUSD',
      'OriginCity',
      'DestinationCity',
      'SenderName',
      'ReceiverName',
      'WeightLbs',
      'CreatedAt',
    ].join(',');

    const escapeCsv = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;

    const lines = rows.map((r) =>
      [
        escapeCsv(r.shipmentRef),
        escapeCsv(r.trackingNumber),
        escapeCsv(r.status),
        escapeCsv(r.selectedService),
        escapeCsv(r.paymentType),
        escapeCsv(r.codAmountUsd.toString()),
        escapeCsv(r.originCity),
        escapeCsv(r.destinationCity),
        escapeCsv(r.senderName),
        escapeCsv(r.receiverName),
        escapeCsv(r.weightLbs.toString()),
        escapeCsv(r.createdAt.toISOString()),
      ].join(','),
    );

    return [header, ...lines].join('\n');
  }

  async getShipmentDetail(tenantId: string, shipmentId: string) {
    const shipment = await this.prisma.withTenant(tenantId, (tx) =>
      tx.shipment.findFirst({
        where: { id: shipmentId, tenantId },
        include: {
          booking: true,
          events: { orderBy: { occurredAt: 'desc' } },
          history: { orderBy: { createdAt: 'desc' } },
          documents: { orderBy: { createdAt: 'desc' } },
          exceptions: { orderBy: { createdAt: 'desc' } },
        },
      }),
    );
    if (!shipment) {
      throw new NotFoundException({ code: 'SHIPMENT_NOT_FOUND', message: 'Shipment not found' });
    }
    return shipment;
  }

  async createShipment(tenantId: string, actorUserId: string, dto: CreateShipmentDto) {
    if (dto.paymentType === PaymentType.COD && (!dto.codAmountUsd || dto.codAmountUsd <= 0)) {
      throw new BadRequestException({
        code: 'COD_AMOUNT_REQUIRED',
        message: 'COD shipments require a positive COD amount in USD',
      });
    }

    const created = await this.prisma.withTenant(tenantId, async (tx) => {
      const [seq, setting, tenant] = await Promise.all([
        this.sequenceService.nextSequence(tx, tenantId, 'SHIPMENT'),
        tx.tenantOperationalSetting.findUnique({ where: { tenantId } }),
        tx.tenant.findUnique({ where: { id: tenantId } }),
      ]);

      const shipmentRef = this.sequenceService.formatShipmentRef(seq);
      const trackingNumber = this.sequenceService.formatTrackingNumber(
        setting?.waybillPrefix ?? 'AXL-US',
        seq,
      );

      const shipment = await tx.shipment.create({
        data: {
          tenantId,
          shipmentRef,
          trackingNumber,
          bookingId: dto.bookingId || null,
          branchId: dto.branchId || null,
          hubId: dto.hubId || null,
          businessType: dto.businessType ?? tenant?.businessType ?? 'COURIER',
          shipmentType: dto.shipmentType,
          selectedService: dto.selectedService,
          paymentType: dto.paymentType,
          status: ShipmentStatus.PENDING_PICKUP,
          customerName: dto.customerName?.trim() || dto.senderName.trim(),
          senderName: dto.senderName.trim(),
          senderPhone: dto.senderPhone.trim(),
          pickupAddress: dto.pickupAddress.trim(),
          originCity: dto.originCity.trim(),
          originState: dto.originState.trim(),
          originPostalCode: dto.originPostalCode.trim(),
          receiverName: dto.receiverName.trim(),
          receiverPhone: dto.receiverPhone.trim(),
          destinationAddress: dto.destinationAddress.trim(),
          destinationCity: dto.destinationCity.trim(),
          destinationState: dto.destinationState.trim(),
          destinationPostalCode: dto.destinationPostalCode.trim(),
          parcelDescription: dto.parcelDescription.trim(),
          weightLbs: dto.weightLbs,
          lengthIn: dto.lengthIn ?? null,
          widthIn: dto.widthIn ?? null,
          heightIn: dto.heightIn ?? null,
          packageQuantity: dto.packageQuantity,
          pickupScheduleAt: dto.pickupScheduleAt ? new Date(dto.pickupScheduleAt) : null,
          deliveryInstructions: dto.deliveryInstructions?.trim() || null,
          codAmountUsd: dto.paymentType === 'COD' ? (dto.codAmountUsd ?? 0) : 0,
          freightFeeUsd: dto.freightFeeUsd ?? 15,
        },
      });

      await tx.shipmentEvent.create({
        data: {
          tenantId,
          shipmentId: shipment.id,
          status: ShipmentStatus.PENDING_PICKUP,
          location: `${shipment.originCity}, ${shipment.originState}`,
          description: 'Shipment created and scheduled for pickup',
          actorUserId,
        },
      });

      await tx.shipmentHistory.create({
        data: {
          tenantId,
          shipmentId: shipment.id,
          actorUserId,
          action: 'SHIPMENT_CREATED',
          newValue: shipment.trackingNumber,
          notes: `Created shipment ${shipmentRef}`,
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          actorUserId,
          action: 'SHIPMENT_CREATED',
          resourceType: 'Shipment',
          resourceId: shipment.id,
          metadata: { shipmentRef, trackingNumber },
        },
      });

      return shipment;
    });

    await this.notifyShipmentCreated(tenantId, created);
    return created;
  }

  private async notifyShipmentCreated(
    tenantId: string,
    shipment: { id: string; trackingNumber: string; receiverPhone: string | null; destinationCity: string },
  ) {
    await this.notificationsService?.recordActivity({
      tenantId,
      event: 'SHIPMENT_CREATED',
      title: `Shipment ${shipment.trackingNumber} Created`,
      message: `New shipment to ${shipment.destinationCity} has been registered.`,
      severity: InAppNotificationSeverity.SUCCESS,
      resourceType: 'Shipment',
      resourceId: shipment.id,
      actionUrl: '/app/shipments',
    });

    if (this.notificationsService && shipment.receiverPhone) {
      await this.notificationsService
        .enqueueNotification(tenantId, {
          event: 'SHIPMENT_CREATED',
          channel: 'SMS',
          recipient: shipment.receiverPhone,
          variables: {
            trackingNumber: shipment.trackingNumber,
            destinationCity: shipment.destinationCity,
          },
        })
        .catch(() => {});
    }
  }

  async cancelShipment(tenantId: string, actorUserId: string, shipmentId: string, reason: string) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.shipment.findFirst({ where: { id: shipmentId, tenantId } });
      if (!existing) {
        throw new NotFoundException({ code: 'SHIPMENT_NOT_FOUND', message: 'Shipment not found' });
      }

      if (!CANCELLABLE_STATUSES.has(existing.status)) {
        throw new BadRequestException({
          code: 'SHIPMENT_NOT_CANCELLABLE',
          message: `Cannot cancel shipment in status "${existing.status}"`,
        });
      }

      const updated = await tx.shipment.update({
        where: { id: existing.id },
        data: {
          status: ShipmentStatus.CANCELLED,
          cancellationReason: reason.trim(),
          cancelledAt: new Date(),
          cancelledById: actorUserId,
        },
      });

      await tx.shipmentEvent.create({
        data: {
          tenantId,
          shipmentId: updated.id,
          status: ShipmentStatus.CANCELLED,
          location: updated.originCity,
          description: `Shipment cancelled: ${reason.trim()}`,
          actorUserId,
        },
      });

      await tx.shipmentHistory.create({
        data: {
          tenantId,
          shipmentId: updated.id,
          actorUserId,
          action: 'SHIPMENT_CANCELLED',
          fieldChanged: 'status',
          oldValue: existing.status,
          newValue: ShipmentStatus.CANCELLED,
          notes: reason.trim(),
        },
      });

      return updated;
    });
  }

  async executeBulkAction(tenantId: string, actorUserId: string, dto: BulkShipmentActionDto) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const shipments = await tx.shipment.findMany({
        where: { tenantId, id: { in: dto.shipmentIds } },
      });

      if (shipments.length !== dto.shipmentIds.length) {
        throw new BadRequestException({
          code: 'INVALID_SHIPMENT_SELECTION',
          message: 'One or more selected shipments do not belong to your tenant',
        });
      }

      let affected = 0;
      for (const s of shipments) {
        if (dto.action === 'CANCEL') {
          if (!CANCELLABLE_STATUSES.has(s.status)) {
            throw new BadRequestException({
              code: 'BULK_CANCEL_INELIGIBLE',
              message: `Shipment ${s.trackingNumber} in status ${s.status} cannot be cancelled`,
            });
          }
          await tx.shipment.update({
            where: { id: s.id },
            data: {
              status: ShipmentStatus.CANCELLED,
              cancellationReason: dto.reason?.trim() || 'Bulk cancellation',
              cancelledAt: new Date(),
              cancelledById: actorUserId,
            },
          });
          affected++;
        } else if (dto.action === 'MARK_IN_TRANSIT') {
          await tx.shipment.update({
            where: { id: s.id },
            data: { status: ShipmentStatus.IN_TRANSIT },
          });
          affected++;
        } else if (dto.action === 'ASSIGN_HUB' && dto.hubId) {
          await tx.shipment.update({
            where: { id: s.id },
            data: { hubId: dto.hubId },
          });
          affected++;
        }

        await tx.shipmentHistory.create({
          data: {
            tenantId,
            shipmentId: s.id,
            actorUserId,
            action: `BULK_${dto.action}`,
            notes: dto.reason ?? null,
          },
        });
      }

      return { affected };
    });
  }

  async updateShipment(
    tenantId: string,
    actorUserId: string,
    shipmentId: string,
    dto: UpdateShipmentDto,
  ) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.shipment.findFirst({ where: { id: shipmentId, tenantId } });
      if (!existing) {
        throw new NotFoundException({ code: 'SHIPMENT_NOT_FOUND', message: 'Shipment not found' });
      }
      if (existing.status === ShipmentStatus.CANCELLED || existing.status === ShipmentStatus.DELIVERED) {
        throw new BadRequestException({
          code: 'SHIPMENT_IMMUTABLE',
          message: `Cannot edit shipment in ${existing.status} status`,
        });
      }

      const data = Object.fromEntries(Object.entries(dto).filter(([, v]) => v !== undefined));
      const updated = await tx.shipment.update({
        where: { id: shipmentId },
        data,
      });

      await tx.shipmentHistory.create({
        data: {
          tenantId,
          shipmentId,
          actorUserId,
          action: 'SHIPMENT_UPDATED',
          notes: `Updated fields: ${Object.keys(data).join(', ') || 'none'}`,
        },
      });

      return updated;
    });
  }
}
