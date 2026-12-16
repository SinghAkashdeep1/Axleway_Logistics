import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { BookingStatus, BusinessType, InAppNotificationSeverity, Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { SequenceService } from '../../database/sequence.service';
import { NotificationsService } from '../notifications/notifications.service';
import type { CreateBookingDto, UpdateBookingDto } from './dto/booking.dto';

@Injectable()
export class BookingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sequenceService: SequenceService,
    @Optional() private readonly notificationsService?: NotificationsService,
  ) {}

  async listBookings(
    tenantId: string,
    query: {
      page?: number;
      limit?: number;
      search?: string;
      status?: BookingStatus;
      businessType?: BusinessType;
    },
  ) {
    const page = Math.max(query.page ?? 1, 1);
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 100);

    const where: Prisma.BookingWhereInput = {
      tenantId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.businessType ? { businessType: query.businessType } : {}),
      ...(query.search
        ? {
            OR: [
              { bookingRef: { contains: query.search, mode: 'insensitive' } },
              { customerName: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    return this.prisma.withTenant(tenantId, async (tx) => {
      const [items, total] = await Promise.all([
        tx.booking.findMany({
          where,
          skip: (page - 1) * limit,
          take: limit,
          orderBy: { createdAt: 'desc' },
          include: { _count: { select: { shipments: true } } },
        }),
        tx.booking.count({ where }),
      ]);

      return { items, total, page, limit, totalPages: Math.ceil(total / limit) };
    });
  }

  async getBookingDetail(tenantId: string, bookingId: string) {
    const booking = await this.prisma.withTenant(tenantId, (tx) =>
      tx.booking.findFirst({
        where: { id: bookingId, tenantId },
        include: {
          shipments: {
            orderBy: { createdAt: 'desc' },
            select: {
              id: true,
              shipmentRef: true,
              trackingNumber: true,
              status: true,
              originCity: true,
              destinationCity: true,
              createdAt: true,
            },
          },
          history: { orderBy: { createdAt: 'desc' } },
        },
      }),
    );

    if (!booking) {
      throw new NotFoundException({ code: 'BOOKING_NOT_FOUND', message: 'Booking not found' });
    }
    return booking;
  }

  async createBooking(tenantId: string, actorUserId: string, dto: CreateBookingDto) {
    const booking = await this.prisma.withTenant(tenantId, async (tx) => {
      const seq = await this.sequenceService.nextSequence(tx, tenantId, 'BOOKING');
      const bookingRef = this.sequenceService.formatBookingRef(seq);

      const booking = await tx.booking.create({
        data: {
          tenantId,
          bookingRef,
          businessType: dto.businessType,
          status: BookingStatus.CONFIRMED,
          branchId: dto.branchId || null,
          hubId: dto.hubId || null,
          customerName: dto.customerName.trim(),
          serviceType: dto.serviceType,
          pickupScheduleAt: dto.pickupScheduleAt ? new Date(dto.pickupScheduleAt) : null,
          notes: dto.notes?.trim() || null,
          workflowData: (dto.workflowData ?? {}) as Prisma.InputJsonValue,
        },
      });

      await tx.bookingHistory.create({
        data: {
          tenantId,
          bookingId: booking.id,
          actorUserId,
          action: 'BOOKING_CREATED',
          newStatus: booking.status,
          notes: `Created ${dto.businessType} booking ${bookingRef}`,
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          actorUserId,
          action: 'BOOKING_CREATED',
          resourceType: 'Booking',
          resourceId: booking.id,
          metadata: { bookingRef, businessType: dto.businessType },
        },
      });

      return booking;
    });

    await this.notificationsService?.recordActivity({
      tenantId,
      actorUserId,
      event: 'BOOKING_CREATED',
      title: `Booking ${booking.bookingRef} Created`,
      message: `${booking.customerName} (${booking.businessType}) booking confirmed.`,
      severity: InAppNotificationSeverity.SUCCESS,
      resourceType: 'Booking',
      resourceId: booking.id,
      actionUrl: '/app/bookings',
    });

    return booking;
  }

  async updateBooking(
    tenantId: string,
    actorUserId: string,
    bookingId: string,
    dto: UpdateBookingDto,
  ) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.booking.findFirst({ where: { id: bookingId, tenantId } });
      if (!existing) {
        throw new NotFoundException({ code: 'BOOKING_NOT_FOUND', message: 'Booking not found' });
      }

      const updated = await tx.booking.update({
        where: { id: existing.id },
        data: {
          customerName: dto.customerName?.trim() ?? existing.customerName,
          serviceType: dto.serviceType ?? existing.serviceType,
          branchId: dto.branchId !== undefined ? dto.branchId || null : existing.branchId,
          hubId: dto.hubId !== undefined ? dto.hubId || null : existing.hubId,
          pickupScheduleAt:
            dto.pickupScheduleAt !== undefined
              ? dto.pickupScheduleAt
                ? new Date(dto.pickupScheduleAt)
                : null
              : existing.pickupScheduleAt,
          notes: dto.notes !== undefined ? dto.notes.trim() || null : existing.notes,
          workflowData:
            dto.workflowData !== undefined
              ? (dto.workflowData as Prisma.InputJsonValue)
              : (existing.workflowData ?? undefined),
        },
      });

      await tx.bookingHistory.create({
        data: {
          tenantId,
          bookingId: updated.id,
          actorUserId,
          action: 'BOOKING_UPDATED',
          previousStatus: existing.status,
          newStatus: updated.status,
          notes: 'Updated booking details',
        },
      });

      return updated;
    });
  }

  async updateStatus(
    tenantId: string,
    actorUserId: string,
    bookingId: string,
    status: BookingStatus,
    notes?: string,
  ) {
    const updated = await this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.booking.findFirst({ where: { id: bookingId, tenantId } });
      if (!existing) {
        throw new NotFoundException({ code: 'BOOKING_NOT_FOUND', message: 'Booking not found' });
      }

      const updated = await tx.booking.update({
        where: { id: existing.id },
        data: { status },
      });

      await tx.bookingHistory.create({
        data: {
          tenantId,
          bookingId: updated.id,
          actorUserId,
          action: 'BOOKING_STATUS_CHANGED',
          previousStatus: existing.status,
          newStatus: status,
          notes: notes ?? null,
        },
      });

      return updated;
    });

    await this.notificationsService?.recordActivity({
      tenantId,
      actorUserId,
      event: 'BOOKING_STATUS_UPDATED',
      title: `Booking ${updated.bookingRef} → ${status.replace(/_/g, ' ')}`,
      message: notes?.trim() || `Booking status updated for ${updated.customerName}.`,
      severity:
        status === BookingStatus.CANCELLED
          ? InAppNotificationSeverity.WARNING
          : InAppNotificationSeverity.INFO,
      resourceType: 'Booking',
      resourceId: updated.id,
      actionUrl: '/app/bookings',
    });

    return updated;
  }
}
