import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  AssignmentStatus,
  AttemptNextAction,
  AttemptOutcome,
  ExceptionStatus,
  ExceptionType,
  InAppNotificationSeverity,
  ShipmentStatus,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import type {
  AssignDeliveriesDto,
  CapturePodDto,
  RecordDeliveryAttemptDto,
} from './dto/delivery.dto';

@Injectable()
export class DeliveriesService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly notificationsService?: NotificationsService,
  ) {}

  async listAssignments(tenantId: string, batchCode?: string, activeOnly = true) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.deliveryAssignment.findMany({
        where: {
          tenantId,
          ...(activeOnly ? { isActive: true } : {}),
          ...(batchCode ? { batchCode } : {}),
        },
        orderBy: { assignedAt: 'desc' },
        include: {
          agent: {
            select: { id: true, agentCode: true, fullName: true, phone: true, zoneName: true },
          },
          shipment: {
            select: {
              id: true,
              trackingNumber: true,
              status: true,
              receiverName: true,
              destinationCity: true,
              paymentType: true,
              codAmountUsd: true,
            },
          },
        },
      }),
    );
  }

  async getDeliveryKpis(tenantId: string) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);

      const [activeAssignments, completedToday, failedAttemptsToday, totalPods, rtoShipments] =
        await Promise.all([
          tx.deliveryAssignment.count({ where: { tenantId, isActive: true } }),
          tx.deliveryAssignment.count({
            where: {
              tenantId,
              status: AssignmentStatus.COMPLETED,
              completedAt: { gte: startOfDay },
            },
          }),
          tx.deliveryAttempt.count({
            where: { tenantId, outcome: AttemptOutcome.FAILED, attemptedAt: { gte: startOfDay } },
          }),
          tx.proofOfDelivery.count({ where: { tenantId } }),
          tx.shipment.count({
            where: {
              tenantId,
              status: {
                in: [
                  ShipmentStatus.RETURN_INITIATED,
                  ShipmentStatus.RETURNING_TO_ORIGIN,
                  ShipmentStatus.RTO,
                  ShipmentStatus.RETURNED_TO_SENDER,
                ],
              },
            },
          }),
        ]);

      return {
        activeAssignments,
        completedToday,
        failedAttemptsToday,
        totalPods,
        rtoShipments,
      };
    });
  }

  async assignShipments(tenantId: string, actorUserId: string, dto: AssignDeliveriesDto) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const agent = await tx.deliveryAgent.findFirst({
        where: { id: dto.agentId, tenantId, isActive: true },
      });
      if (!agent) {
        throw new BadRequestException({ code: 'AGENT_INVALID', message: 'Active agent not found' });
      }

      const shipments = await tx.shipment.findMany({
        where: { tenantId, id: { in: dto.shipmentIds } },
      });
      if (shipments.length !== dto.shipmentIds.length) {
        throw new BadRequestException({
          code: 'INVALID_SHIPMENTS',
          message: 'One or more shipments do not belong to your tenant',
        });
      }

      const existingActive = await tx.deliveryAssignment.findMany({
        where: { tenantId, shipmentId: { in: dto.shipmentIds }, isActive: true },
      });
      if (existingActive.length > 0) {
        throw new ConflictException({
          code: 'DUPLICATE_ASSIGNMENT',
          message:
            'One or more shipments already have an active delivery assignment. Use reassign instead.',
        });
      }

      const batchCode = dto.batchCode?.trim() || `BATCH-${Date.now()}`;
      const created = [];

      for (const s of shipments) {
        const assignment = await tx.deliveryAssignment.create({
          data: {
            tenantId,
            shipmentId: s.id,
            agentId: agent.id,
            batchCode,
            status: AssignmentStatus.ASSIGNED,
            isActive: true,
            assignedById: actorUserId,
            notes: dto.notes?.trim() || null,
          },
        });
        created.push(assignment);

        await tx.shipment.update({
          where: { id: s.id },
          data: {
            status: ShipmentStatus.OUT_FOR_DELIVERY,
            assignedAgentName: agent.fullName,
          },
        });

        await tx.shipmentEvent.create({
          data: {
            tenantId,
            shipmentId: s.id,
            eventType: 'OUT_FOR_DELIVERY',
            previousStatus: s.status,
            newStatus: ShipmentStatus.OUT_FOR_DELIVERY,
            status: ShipmentStatus.OUT_FOR_DELIVERY,
            location: agent.zoneName ?? s.destinationCity,
            description: `Assigned to ${agent.fullName} (${batchCode})`,
            actorUserId,
          },
        });
      }

      return { batchCode, assignedCount: created.length, assignments: created };
    });
  }

  async reassignDelivery(
    tenantId: string,
    actorUserId: string,
    shipmentId: string,
    newAgentId: string,
    notes?: string,
  ) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const [shipment, newAgent, currentAssignment] = await Promise.all([
        tx.shipment.findFirst({ where: { id: shipmentId, tenantId } }),
        tx.deliveryAgent.findFirst({ where: { id: newAgentId, tenantId, isActive: true } }),
        tx.deliveryAssignment.findFirst({ where: { shipmentId, tenantId, isActive: true } }),
      ]);

      if (!shipment) {
        throw new NotFoundException({ code: 'SHIPMENT_NOT_FOUND', message: 'Shipment not found' });
      }
      if (!newAgent) {
        throw new BadRequestException({
          code: 'AGENT_INVALID',
          message: 'New active agent not found',
        });
      }

      if (currentAssignment) {
        await tx.deliveryAssignment.update({
          where: { id: currentAssignment.id },
          data: { status: AssignmentStatus.REASSIGNED, isActive: false },
        });
      }

      const nextAssignment = await tx.deliveryAssignment.create({
        data: {
          tenantId,
          shipmentId,
          agentId: newAgent.id,
          batchCode: currentAssignment?.batchCode ?? `REASSIGN-${Date.now()}`,
          status: AssignmentStatus.ASSIGNED,
          isActive: true,
          assignedById: actorUserId,
          notes: notes?.trim() || 'Reassigned delivery',
        },
      });

      await tx.shipment.update({
        where: { id: shipment.id },
        data: { assignedAgentName: newAgent.fullName },
      });

      await tx.shipmentHistory.create({
        data: {
          tenantId,
          shipmentId,
          actorUserId,
          action: 'DELIVERY_REASSIGNED',
          newValue: newAgent.fullName,
          notes: notes?.trim() || null,
        },
      });

      return nextAssignment;
    });
  }

  async recordAttempt(
    tenantId: string,
    actorUserId: string,
    shipmentId: string,
    dto: RecordDeliveryAttemptDto,
  ) {
    if (dto.idempotencyKey) {
      const existing = await this.prisma.deliveryAttempt.findUnique({
        where: { idempotencyKey: dto.idempotencyKey },
      });
      if (existing && existing.tenantId === tenantId) {
        return { attempt: existing, deduplicated: true };
      }
    }

    if (dto.outcome === 'FAILED' && (!dto.failureReason || dto.failureReason.trim().length < 3)) {
      throw new BadRequestException({
        code: 'FAILURE_REASON_REQUIRED',
        message: 'Failed delivery attempts require a failure reason',
      });
    }

    const attempt = await this.prisma.withTenant(tenantId, async (tx) => {
      const shipment = await tx.shipment.findFirst({ where: { id: shipmentId, tenantId } });
      if (!shipment) {
        throw new NotFoundException({ code: 'SHIPMENT_NOT_FOUND', message: 'Shipment not found' });
      }

      const activeAssignment = await tx.deliveryAssignment.findFirst({
        where: { shipmentId, tenantId, isActive: true },
      });
      const prevCount = await tx.deliveryAttempt.count({ where: { shipmentId, tenantId } });

      const created = await tx.deliveryAttempt.create({
        data: {
          tenantId,
          shipmentId,
          assignmentId: activeAssignment?.id ?? null,
          agentId: activeAssignment?.agentId ?? null,
          attemptNumber: prevCount + 1,
          outcome: dto.outcome as AttemptOutcome,
          failureReason: dto.failureReason?.trim() || null,
          nextAction: (dto.nextAction ?? 'NONE') as AttemptNextAction,
          notes: dto.notes?.trim() || null,
          idempotencyKey: dto.idempotencyKey ?? null,
        },
      });

      if (dto.outcome === 'FAILED') {
        await tx.shipment.update({
          where: { id: shipmentId },
          data: { status: ShipmentStatus.DELIVERY_FAILED },
        });
        await tx.shipmentEvent.create({
          data: {
            tenantId,
            shipmentId,
            eventType: 'DELIVERY_FAILED',
            previousStatus: shipment.status,
            newStatus: ShipmentStatus.DELIVERY_FAILED,
            status: ShipmentStatus.DELIVERY_FAILED,
            location: shipment.destinationCity,
            description: `Attempt #${prevCount + 1} failed: ${dto.failureReason?.trim()}`,
            actorUserId,
          },
        });
        await tx.shipmentException.create({
          data: {
            tenantId,
            shipmentId,
            exceptionType: ExceptionType.FAILED_DELIVERY,
            status: ExceptionStatus.OPEN,
            reason: dto.failureReason!.trim(),
            createdById: actorUserId,
          },
        });
      }

      return created;
    });

    await this.notificationsService?.recordActivity({
      tenantId,
      actorUserId,
      event:
        dto.outcome === AttemptOutcome.FAILED
          ? 'DELIVERY_ATTEMPT_FAILED'
          : 'DELIVERY_ATTEMPT_RECORDED',
      title:
        dto.outcome === AttemptOutcome.FAILED
          ? 'Delivery Attempt Failed'
          : 'Delivery Attempt Recorded',
      message:
        dto.outcome === AttemptOutcome.FAILED
          ? dto.failureReason || 'Delivery attempt failed.'
          : `Delivery attempt outcome: ${dto.outcome}.`,
      severity:
        dto.outcome === AttemptOutcome.FAILED
          ? InAppNotificationSeverity.WARNING
          : InAppNotificationSeverity.SUCCESS,
      resourceType: 'Shipment',
      resourceId: shipmentId,
      actionUrl: '/app/deliveries',
    });

    if (this.notificationsService && dto.outcome === AttemptOutcome.FAILED) {
      const sh = await this.prisma.shipment.findFirst({
        where: { id: shipmentId, tenantId },
        select: { trackingNumber: true, receiverPhone: true, destinationCity: true },
      });
      if (sh?.receiverPhone) {
        await this.notificationsService
          .enqueueNotification(tenantId, {
            event: 'DELIVERY_FAILED',
            channel: 'SMS',
            recipient: sh.receiverPhone,
            variables: {
              trackingNumber: sh.trackingNumber,
              destinationCity: sh.destinationCity,
              reason: dto.failureReason ?? 'Delivery attempt failed',
            },
          })
          .catch(() => {});
      }
    }

    return { attempt, deduplicated: false };
  }

  async capturePod(tenantId: string, actorUserId: string, shipmentId: string, dto: CapturePodDto) {
    if (dto.idempotencyKey) {
      const existing = await this.prisma.proofOfDelivery.findUnique({
        where: { idempotencyKey: dto.idempotencyKey },
      });
      if (existing && existing.tenantId === tenantId) {
        return { pod: existing, deduplicated: true };
      }
    }

    const pod = await this.prisma.withTenant(tenantId, async (tx) => {
      const shipment = await tx.shipment.findFirst({ where: { id: shipmentId, tenantId } });
      if (!shipment) {
        throw new NotFoundException({ code: 'SHIPMENT_NOT_FOUND', message: 'Shipment not found' });
      }

      const existingPod = await tx.proofOfDelivery.findUnique({ where: { shipmentId } });
      if (existingPod) {
        return existingPod;
      }

      const activeAssignment = await tx.deliveryAssignment.findFirst({
        where: { shipmentId, tenantId, isActive: true },
      });

      const createdPod = await tx.proofOfDelivery.create({
        data: {
          tenantId,
          shipmentId,
          agentId: activeAssignment?.agentId ?? null,
          recipientName: dto.recipientName.trim(),
          recipientContact: dto.recipientContact?.trim() || null,
          signatureDataUrl: dto.signatureDataUrl || null,
          photoEvidenceUrl: dto.photoEvidenceUrl || null,
          notes: dto.notes?.trim() || null,
          idempotencyKey: dto.idempotencyKey ?? null,
        },
      });

      if (activeAssignment) {
        await tx.deliveryAssignment.update({
          where: { id: activeAssignment.id },
          data: {
            status: AssignmentStatus.COMPLETED,
            isActive: false,
            completedAt: new Date(),
          },
        });
      }

      await tx.shipment.update({
        where: { id: shipmentId },
        data: { status: ShipmentStatus.DELIVERED },
      });

      await tx.shipmentEvent.create({
        data: {
          tenantId,
          shipmentId,
          eventType: 'POD_CAPTURED',
          previousStatus: shipment.status,
          newStatus: ShipmentStatus.DELIVERED,
          status: ShipmentStatus.DELIVERED,
          location: shipment.destinationCity,
          description: `Delivered to ${dto.recipientName.trim()}`,
          actorUserId,
        },
      });

      return createdPod;
    });

    return { pod, deduplicated: false };
  }

  async scheduleRedelivery(tenantId: string, actorUserId: string, shipmentId: string) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const shipment = await tx.shipment.findFirst({ where: { id: shipmentId, tenantId } });
      if (!shipment) {
        throw new NotFoundException({ code: 'SHIPMENT_NOT_FOUND', message: 'Shipment not found' });
      }
      if (
        shipment.status !== ShipmentStatus.DELIVERY_FAILED &&
        shipment.status !== ShipmentStatus.FAILED_DELIVERY
      ) {
        throw new BadRequestException({
          code: 'REDELIVERY_NOT_ELIGIBLE',
          message: 'Only failed deliveries can be scheduled for redelivery',
        });
      }

      const updated = await tx.shipment.update({
        where: { id: shipmentId },
        data: { status: ShipmentStatus.OUT_FOR_DELIVERY },
      });

      await tx.shipmentEvent.create({
        data: {
          tenantId,
          shipmentId,
          eventType: 'REDELIVERY_SCHEDULED',
          previousStatus: shipment.status,
          newStatus: ShipmentStatus.OUT_FOR_DELIVERY,
          status: ShipmentStatus.OUT_FOR_DELIVERY,
          location: shipment.destinationCity,
          description: 'Scheduled for redelivery',
          actorUserId,
        },
      });

      return updated;
    });
  }

  async advanceRto(
    tenantId: string,
    actorUserId: string,
    shipmentId: string,
    targetStatus: 'RETURN_INITIATED' | 'RETURNING_TO_ORIGIN' | 'RETURNED_TO_SENDER',
    location: string,
    reason?: string,
  ) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const shipment = await tx.shipment.findFirst({ where: { id: shipmentId, tenantId } });
      if (!shipment) {
        throw new NotFoundException({ code: 'SHIPMENT_NOT_FOUND', message: 'Shipment not found' });
      }

      const activeAssignment = await tx.deliveryAssignment.findFirst({
        where: { shipmentId, tenantId, isActive: true },
      });
      if (activeAssignment) {
        await tx.deliveryAssignment.update({
          where: { id: activeAssignment.id },
          data: { status: AssignmentStatus.FAILED, isActive: false },
        });
      }

      const updated = await tx.shipment.update({
        where: { id: shipmentId },
        data: { status: targetStatus },
      });

      await tx.shipmentEvent.create({
        data: {
          tenantId,
          shipmentId,
          eventType: 'RTO_UPDATE',
          previousStatus: shipment.status,
          newStatus: targetStatus,
          status: targetStatus,
          location: location.trim(),
          description: reason?.trim() || `Return status updated to ${targetStatus}`,
          actorUserId,
        },
      });

      return updated;
    });
  }
}
