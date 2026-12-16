import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InAppNotificationSeverity, Prisma, TicketStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { SequenceService } from '../../database/sequence.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  AddTicketCommentDto,
  AssignTicketDto,
  CreateTicketDto,
  ListTicketsQueryDto,
  UpdateTicketStatusDto,
} from './dto/support.dto';

@Injectable()
export class SupportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sequences: SequenceService,
    @Optional() private readonly notificationsService?: NotificationsService,
  ) {}

  async listTickets(tenantId: string, query: ListTicketsQueryDto) {
    const where: Prisma.SupportTicketWhereInput = {
      tenantId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.category ? { category: query.category } : {}),
      ...(query.priority ? { priority: query.priority } : {}),
      ...(query.search
        ? {
            OR: [
              { ticketRef: { contains: query.search, mode: 'insensitive' } },
              { subject: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.supportTicket.findMany({
        where,
        include: {
          customer: { select: { id: true, name: true, customerCode: true } },
          shipment: { select: { id: true, trackingNumber: true, status: true } },
          _count: { select: { comments: true } },
        },
        orderBy: [{ createdAt: 'desc' }],
        take: 100,
      }),
    );
  }

  async getTicket(tenantId: string, id: string) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const ticket = await tx.supportTicket.findFirst({
        where: { id, tenantId },
        include: {
          customer: {
            select: { id: true, name: true, customerCode: true, phone: true, email: true },
          },
          shipment: {
            select: {
              id: true,
              shipmentRef: true,
              trackingNumber: true,
              status: true,
              destinationCity: true,
            },
          },
          comments: { orderBy: { createdAt: 'asc' } },
          history: { orderBy: { createdAt: 'desc' } },
        },
      });
      if (!ticket) {
        throw new NotFoundException('Support ticket not found');
      }
      return ticket;
    });
  }

  async createTicket(tenantId: string, actorUserId: string, dto: CreateTicketDto) {
    const ticket = await this.prisma.withTenant(tenantId, async (tx) => {
      if (dto.customerId) {
        const customer = await tx.customer.findFirst({
          where: { id: dto.customerId, tenantId },
        });
        if (!customer) throw new NotFoundException('Customer not found');
      }
      if (dto.shipmentId) {
        const shipment = await tx.shipment.findFirst({
          where: { id: dto.shipmentId, tenantId },
        });
        if (!shipment) throw new NotFoundException('Shipment not found');
      }

      const seq = await this.sequences.nextSequence(tx, tenantId, 'TICKET');
      const ticketRef = this.sequences.formatTicketRef(seq);

      const ticket = await tx.supportTicket.create({
        data: {
          tenantId,
          ticketRef,
          category: dto.category,
          priority: dto.priority,
          status: TicketStatus.OPEN,
          subject: dto.subject.trim(),
          description: dto.description.trim(),
          customerId: dto.customerId ?? null,
          shipmentId: dto.shipmentId ?? null,
          createdByUserId: actorUserId,
        },
      });

      await tx.supportTicketHistory.create({
        data: {
          tenantId,
          ticketId: ticket.id,
          actorUserId,
          action: 'TICKET_CREATED',
          newStatus: TicketStatus.OPEN,
          details: `Created ${dto.category} ticket (${dto.priority})`,
        },
      });

      return ticket;
    });

    await this.notificationsService?.recordActivity({
      tenantId,
      actorUserId,
      event: 'SUPPORT_TICKET_CREATED',
      title: `Support Ticket ${ticket.ticketRef} Opened`,
      message: `${ticket.subject} (${ticket.priority} priority).`,
      severity:
        ticket.priority === 'URGENT' || ticket.priority === 'HIGH'
          ? InAppNotificationSeverity.WARNING
          : InAppNotificationSeverity.INFO,
      resourceType: 'SupportTicket',
      resourceId: ticket.id,
      actionUrl: '/app/support',
    });

    return ticket;
  }

  async assignTicket(
    tenantId: string,
    ticketId: string,
    actorUserId: string,
    dto: AssignTicketDto,
  ) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.supportTicket.findFirst({
        where: { id: ticketId, tenantId },
      });
      if (!existing) throw new NotFoundException('Support ticket not found');

      const assignee = await tx.user.findFirst({
        where: { id: dto.assignedToUserId, tenantId },
      });
      if (!assignee) throw new NotFoundException('Assignee user not found in tenant');

      const nextStatus =
        existing.status === TicketStatus.OPEN ? TicketStatus.IN_PROGRESS : existing.status;

      const updated = await tx.supportTicket.update({
        where: { id: ticketId },
        data: {
          assignedToUserId: dto.assignedToUserId,
          status: nextStatus,
        },
      });

      await tx.supportTicketHistory.create({
        data: {
          tenantId,
          ticketId,
          actorUserId,
          action: 'TICKET_ASSIGNED',
          previousStatus: existing.status,
          newStatus: nextStatus,
          details: `Assigned to ${assignee.firstName} ${assignee.lastName}`,
        },
      });

      return updated;
    });
  }

  async updateStatus(
    tenantId: string,
    ticketId: string,
    actorUserId: string,
    dto: UpdateTicketStatusDto,
  ) {
    const updated = await this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.supportTicket.findFirst({
        where: { id: ticketId, tenantId },
      });
      if (!existing) throw new NotFoundException('Support ticket not found');

      const isResolved = dto.status === TicketStatus.RESOLVED || dto.status === TicketStatus.CLOSED;

      const updated = await tx.supportTicket.update({
        where: { id: ticketId },
        data: {
          status: dto.status,
          ...(dto.investigationFindings !== undefined
            ? { investigationFindings: dto.investigationFindings.trim() }
            : {}),
          ...(dto.resolutionNotes !== undefined
            ? { resolutionNotes: dto.resolutionNotes.trim() }
            : {}),
          ...(isResolved && !existing.resolvedAt ? { resolvedAt: new Date() } : {}),
        },
      });

      await tx.supportTicketHistory.create({
        data: {
          tenantId,
          ticketId,
          actorUserId,
          action: 'STATUS_UPDATED',
          previousStatus: existing.status,
          newStatus: dto.status,
          details: dto.resolutionNotes?.trim() || `Status changed to ${dto.status}`,
        },
      });

      return updated;
    });

    await this.notificationsService?.recordActivity({
      tenantId,
      actorUserId,
      event: 'SUPPORT_TICKET_STATUS_UPDATED',
      title: `Ticket ${updated.ticketRef} → ${dto.status.replace(/_/g, ' ')}`,
      message: dto.resolutionNotes?.trim() || updated.subject,
      severity:
        dto.status === TicketStatus.RESOLVED || dto.status === TicketStatus.CLOSED
          ? InAppNotificationSeverity.SUCCESS
          : InAppNotificationSeverity.INFO,
      resourceType: 'SupportTicket',
      resourceId: updated.id,
      actionUrl: '/app/support',
    });

    return updated;
  }

  async addComment(
    tenantId: string,
    ticketId: string,
    actorUserId: string,
    dto: AddTicketCommentDto,
  ) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.supportTicket.findFirst({
        where: { id: ticketId, tenantId },
      });
      if (!existing) throw new NotFoundException('Support ticket not found');

      const comment = await tx.supportTicketComment.create({
        data: {
          tenantId,
          ticketId,
          authorUserId: actorUserId,
          isInternal: Boolean(dto.isInternal),
          body: dto.body.trim(),
        },
      });

      await tx.supportTicketHistory.create({
        data: {
          tenantId,
          ticketId,
          actorUserId,
          action: dto.isInternal ? 'INTERNAL_NOTE_ADDED' : 'COMMENT_ADDED',
          details: dto.isInternal ? 'Added internal investigation note' : 'Added ticket reply',
        },
      });

      return comment;
    });
  }
}
