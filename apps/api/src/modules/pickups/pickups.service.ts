import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { ExceptionStatus, ExceptionType, InAppNotificationSeverity, PickupStatus, ShipmentStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { SequenceService } from '../../database/sequence.service';
import { NotificationsService } from '../notifications/notifications.service';
import type { CreatePickupDto } from './dto/pickup.dto';

@Injectable()
export class PickupsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sequenceService: SequenceService,
    @Optional() private readonly notificationsService?: NotificationsService,
  ) {}

  async listPickups(tenantId: string, status?: PickupStatus, agentId?: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.pickupRequest.findMany({
        where: {
          tenantId,
          ...(status ? { status } : {}),
          ...(agentId ? { assignedAgentId: agentId } : {}),
        },
        orderBy: { createdAt: 'desc' },
        include: {
          assignedAgent: { select: { id: true, agentCode: true, fullName: true, phone: true } },
          shipment: { select: { id: true, trackingNumber: true, status: true } },
        },
      }),
    );
  }

  async createPickup(tenantId: string, actorUserId: string, dto: CreatePickupDto) {
    const pickup = await this.prisma.withTenant(tenantId, async (tx) => {
      const seq = await this.sequenceService.nextSequence(tx, tenantId, 'PICKUP');
      const pickupRef = this.sequenceService.formatPickupRef(seq);

      const pickup = await tx.pickupRequest.create({
        data: {
          tenantId,
          pickupRef,
          shipmentId: dto.shipmentId || null,
          customerName: dto.customerName.trim(),
          contactPhone: dto.contactPhone.trim(),
          pickupAddress: dto.pickupAddress.trim(),
          city: dto.city.trim(),
          state: dto.state.trim(),
          postalCode: dto.postalCode.trim(),
          scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : null,
          status: dto.scheduledAt ? PickupStatus.SCHEDULED : PickupStatus.REQUESTED,
          notes: dto.notes?.trim() || null,
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          actorUserId,
          action: 'PICKUP_CREATED',
          resourceType: 'PickupRequest',
          resourceId: pickup.id,
          metadata: { pickupRef },
        },
      });

      return pickup;
    });

    await this.notificationsService?.recordActivity({
      tenantId,
      actorUserId,
      event: 'PICKUP_REQUESTED',
      title: `Pickup ${pickup.pickupRef} Requested`,
      message: `Pickup for ${pickup.customerName} in ${pickup.city}, ${pickup.state}.`,
      severity: InAppNotificationSeverity.INFO,
      resourceType: 'PickupRequest',
      resourceId: pickup.id,
      actionUrl: '/app/pickups',
    });

    return pickup;
  }

  async schedulePickup(tenantId: string, pickupId: string, scheduledAt: string, notes?: string) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.pickupRequest.findFirst({ where: { id: pickupId, tenantId } });
      if (!existing) {
        throw new NotFoundException({
          code: 'PICKUP_NOT_FOUND',
          message: 'Pickup request not found',
        });
      }
      return tx.pickupRequest.update({
        where: { id: existing.id },
        data: {
          scheduledAt: new Date(scheduledAt),
          status: existing.assignedAgentId ? PickupStatus.ASSIGNED : PickupStatus.SCHEDULED,
          notes: notes !== undefined ? notes.trim() : existing.notes,
        },
      });
    });
  }

  async assignAgent(tenantId: string, actorUserId: string, pickupId: string, agentId: string) {
    const updated = await this.prisma.withTenant(tenantId, async (tx) => {
      const [pickup, agent] = await Promise.all([
        tx.pickupRequest.findFirst({ where: { id: pickupId, tenantId } }),
        tx.deliveryAgent.findFirst({ where: { id: agentId, tenantId, isActive: true } }),
      ]);
      if (!pickup) {
        throw new NotFoundException({
          code: 'PICKUP_NOT_FOUND',
          message: 'Pickup request not found',
        });
      }
      if (!agent) {
        throw new BadRequestException({
          code: 'AGENT_INVALID',
          message: 'Active delivery agent not found',
        });
      }

      const updated = await tx.pickupRequest.update({
        where: { id: pickup.id },
        data: {
          assignedAgentId: agent.id,
          status: PickupStatus.ASSIGNED,
        },
      });

      if (pickup.shipmentId) {
        await tx.shipment.updateMany({
          where: { id: pickup.shipmentId, tenantId },
          data: { assignedAgentName: agent.fullName },
        });
      }

      await tx.auditLog.create({
        data: {
          tenantId,
          actorUserId,
          action: 'PICKUP_AGENT_ASSIGNED',
          resourceType: 'PickupRequest',
          resourceId: updated.id,
          metadata: { agentId: agent.id },
        },
      });

      return updated;
    });

    await this.notificationsService?.recordActivity({
      tenantId,
      actorUserId,
      event: 'PICKUP_AGENT_ASSIGNED',
      title: `Pickup ${updated.pickupRef} Assigned`,
      message: `Pickup assigned to delivery agent.`,
      severity: InAppNotificationSeverity.INFO,
      resourceType: 'PickupRequest',
      resourceId: updated.id,
      actionUrl: '/app/pickups',
    });

    return updated;
  }

  async confirmPickup(
    tenantId: string,
    actorUserId: string,
    pickupId: string,
    notes?: string,
    idempotencyKey?: string,
  ) {
    if (idempotencyKey) {
      const existing = await this.prisma.pickupRequest.findUnique({ where: { idempotencyKey } });
      if (existing && existing.tenantId === tenantId) {
        return { pickup: existing, deduplicated: true };
      }
    }

    const pickup = await this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.pickupRequest.findFirst({ where: { id: pickupId, tenantId } });
      if (!existing) {
        throw new NotFoundException({
          code: 'PICKUP_NOT_FOUND',
          message: 'Pickup request not found',
        });
      }
      if (existing.status === PickupStatus.CONFIRMED) {
        return existing;
      }

      const updated = await tx.pickupRequest.update({
        where: { id: existing.id },
        data: {
          status: PickupStatus.CONFIRMED,
          confirmedAt: new Date(),
          notes: notes !== undefined ? notes.trim() : existing.notes,
          idempotencyKey: idempotencyKey ?? existing.idempotencyKey,
        },
      });

      if (existing.shipmentId) {
        await tx.shipment.updateMany({
          where: { id: existing.shipmentId, tenantId },
          data: { status: ShipmentStatus.PICKED_UP },
        });
        await tx.shipmentEvent.create({
          data: {
            tenantId,
            shipmentId: existing.shipmentId,
            eventType: 'PICKUP_CONFIRMED',
            newStatus: ShipmentStatus.PICKED_UP,
            status: ShipmentStatus.PICKED_UP,
            location: `${existing.city}, ${existing.state}`,
            description: `Pickup ${existing.pickupRef} confirmed`,
            actorUserId,
          },
        });
      }

      return updated;
    });

    await this.notificationsService?.recordActivity({
      tenantId,
      actorUserId,
      event: 'PICKUP_CONFIRMED',
      title: `Pickup ${pickup.pickupRef} Confirmed`,
      message: `Pickup for ${pickup.customerName} has been confirmed.`,
      severity: InAppNotificationSeverity.SUCCESS,
      resourceType: 'PickupRequest',
      resourceId: pickup.id,
      actionUrl: '/app/pickups',
    });

    return { pickup, deduplicated: false };
  }

  async failPickup(
    tenantId: string,
    actorUserId: string,
    pickupId: string,
    failureReason: string,
    notes?: string,
    idempotencyKey?: string,
  ) {
    if (idempotencyKey) {
      const existing = await this.prisma.pickupRequest.findUnique({ where: { idempotencyKey } });
      if (existing && existing.tenantId === tenantId) {
        return { pickup: existing, deduplicated: true };
      }
    }

    const pickup = await this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.pickupRequest.findFirst({ where: { id: pickupId, tenantId } });
      if (!existing) {
        throw new NotFoundException({
          code: 'PICKUP_NOT_FOUND',
          message: 'Pickup request not found',
        });
      }

      const updated = await tx.pickupRequest.update({
        where: { id: existing.id },
        data: {
          status: PickupStatus.FAILED,
          failureReason: failureReason.trim(),
          notes: notes !== undefined ? notes.trim() : existing.notes,
          idempotencyKey: idempotencyKey ?? existing.idempotencyKey,
        },
      });

      if (existing.shipmentId) {
        await tx.shipmentException.create({
          data: {
            tenantId,
            shipmentId: existing.shipmentId,
            exceptionType: ExceptionType.FAILED_PICKUP,
            status: ExceptionStatus.OPEN,
            reason: failureReason.trim(),
            createdById: actorUserId,
          },
        });
      }

      return updated;
    });

    await this.notificationsService?.recordActivity({
      tenantId,
      actorUserId,
      event: 'PICKUP_FAILED',
      title: `Pickup ${pickup.pickupRef} Failed`,
      message: failureReason.trim(),
      severity: InAppNotificationSeverity.WARNING,
      resourceType: 'PickupRequest',
      resourceId: pickup.id,
      actionUrl: '/app/pickups',
    });

    return { pickup, deduplicated: false };
  }
}
