import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ExceptionStatus, ExceptionType, InAppNotificationSeverity, Prisma, ShipmentStatus } from '@prisma/client';
import type { AuthUserProfile } from '@logistics/shared-types';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { TrackingGateway } from '../tracking/tracking.gateway';

export const ALLOWED_TRANSITIONS: Record<ShipmentStatus, ShipmentStatus[]> = {
  BOOKING_CREATED: [ShipmentStatus.SHIPMENT_CREATED, ShipmentStatus.CANCELLED],
  SHIPMENT_CREATED: [
    ShipmentStatus.PENDING_PICKUP,
    ShipmentStatus.PICKUP_SCHEDULED,
    ShipmentStatus.CANCELLED,
  ],
  PENDING_PICKUP: [
    ShipmentStatus.PICKUP_SCHEDULED,
    ShipmentStatus.PICKUP_ASSIGNED,
    ShipmentStatus.PICKED_UP,
    ShipmentStatus.IN_TRANSIT,
    ShipmentStatus.ON_HOLD,
    ShipmentStatus.CANCELLED,
  ],
  PICKUP_SCHEDULED: [
    ShipmentStatus.PICKUP_ASSIGNED,
    ShipmentStatus.PICKED_UP,
    ShipmentStatus.EXCEPTION,
    ShipmentStatus.ON_HOLD,
    ShipmentStatus.CANCELLED,
  ],
  PICKUP_ASSIGNED: [
    ShipmentStatus.PICKED_UP,
    ShipmentStatus.EXCEPTION,
    ShipmentStatus.ON_HOLD,
    ShipmentStatus.CANCELLED,
  ],
  PICKED_UP: [
    ShipmentStatus.RECEIVED_AT_HUB,
    ShipmentStatus.IN_TRANSIT,
    ShipmentStatus.ON_HOLD,
    ShipmentStatus.EXCEPTION,
  ],
  RECEIVED_AT_HUB: [
    ShipmentStatus.PROCESSING,
    ShipmentStatus.DISPATCHED,
    ShipmentStatus.ON_HOLD,
    ShipmentStatus.EXCEPTION,
  ],
  PROCESSING: [ShipmentStatus.DISPATCHED, ShipmentStatus.ON_HOLD, ShipmentStatus.EXCEPTION],
  DISPATCHED: [
    ShipmentStatus.IN_TRANSIT,
    ShipmentStatus.ARRIVED_AT_DESTINATION_HUB,
    ShipmentStatus.ON_HOLD,
    ShipmentStatus.EXCEPTION,
  ],
  IN_TRANSIT: [
    ShipmentStatus.ARRIVED_AT_DESTINATION_HUB,
    ShipmentStatus.OUT_FOR_DELIVERY,
    ShipmentStatus.ON_HOLD,
    ShipmentStatus.EXCEPTION,
    ShipmentStatus.RETURN_INITIATED,
    ShipmentStatus.CANCELLED,
  ],
  ARRIVED_AT_DESTINATION_HUB: [
    ShipmentStatus.OUT_FOR_DELIVERY,
    ShipmentStatus.ON_HOLD,
    ShipmentStatus.EXCEPTION,
    ShipmentStatus.RETURN_INITIATED,
  ],
  OUT_FOR_DELIVERY: [
    ShipmentStatus.DELIVERED,
    ShipmentStatus.DELIVERY_FAILED,
    ShipmentStatus.FAILED_DELIVERY,
    ShipmentStatus.ON_HOLD,
    ShipmentStatus.EXCEPTION,
  ],
  DELIVERED: [],
  DELIVERY_FAILED: [
    ShipmentStatus.OUT_FOR_DELIVERY,
    ShipmentStatus.ON_HOLD,
    ShipmentStatus.RETURN_INITIATED,
    ShipmentStatus.RTO,
  ],
  FAILED_DELIVERY: [
    ShipmentStatus.OUT_FOR_DELIVERY,
    ShipmentStatus.ON_HOLD,
    ShipmentStatus.RETURN_INITIATED,
    ShipmentStatus.RTO,
  ],
  ON_HOLD: [
    ShipmentStatus.PROCESSING,
    ShipmentStatus.IN_TRANSIT,
    ShipmentStatus.OUT_FOR_DELIVERY,
    ShipmentStatus.RETURN_INITIATED,
    ShipmentStatus.CANCELLED,
  ],
  EXCEPTION: [
    ShipmentStatus.PROCESSING,
    ShipmentStatus.IN_TRANSIT,
    ShipmentStatus.ON_HOLD,
    ShipmentStatus.RETURN_INITIATED,
    ShipmentStatus.CANCELLED,
  ],
  RETURN_INITIATED: [ShipmentStatus.RETURNING_TO_ORIGIN, ShipmentStatus.RTO],
  RETURNING_TO_ORIGIN: [ShipmentStatus.RETURNED_TO_SENDER],
  RTO: [ShipmentStatus.RETURNING_TO_ORIGIN, ShipmentStatus.RETURNED_TO_SENDER],
  RETURNED_TO_SENDER: [],
  CANCELLED: [],
};

const REASON_REQUIRED_STATUSES = new Set<ShipmentStatus>([
  ShipmentStatus.DELIVERY_FAILED,
  ShipmentStatus.FAILED_DELIVERY,
  ShipmentStatus.ON_HOLD,
  ShipmentStatus.EXCEPTION,
  ShipmentStatus.RETURN_INITIATED,
  ShipmentStatus.RTO,
  ShipmentStatus.CANCELLED,
]);

const ETA_ELIGIBLE_STATUSES = new Set<ShipmentStatus>([
  ShipmentStatus.PICKED_UP,
  ShipmentStatus.RECEIVED_AT_HUB,
  ShipmentStatus.PROCESSING,
  ShipmentStatus.DISPATCHED,
  ShipmentStatus.IN_TRANSIT,
  ShipmentStatus.ARRIVED_AT_DESTINATION_HUB,
]);

export interface TransitionInput {
  targetStatus: ShipmentStatus;
  location: string;
  description?: string;
  reason?: string;
  assignedAgentName?: string;
  idempotencyKey?: string;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class ShipmentLifecycleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly trackingGateway: TrackingGateway,
    @Optional() private readonly notificationsService?: NotificationsService,
  ) {}

  getAllowedNextStates(currentStatus: ShipmentStatus): ShipmentStatus[] {
    return ALLOWED_TRANSITIONS[currentStatus] ?? [];
  }

  async transitionStatus(user: AuthUserProfile, shipmentId: string, input: TransitionInput) {
    if (!input.location || input.location.trim().length < 2) {
      throw new BadRequestException({
        code: 'LOCATION_REQUIRED',
        message: 'A valid location is required for lifecycle transitions',
      });
    }

    if (
      REASON_REQUIRED_STATUSES.has(input.targetStatus) &&
      (!input.reason || input.reason.trim().length < 5)
    ) {
      throw new BadRequestException({
        code: 'EXCEPTION_REASON_REQUIRED',
        message: `Transitioning to "${input.targetStatus}" requires a reason (min 5 characters)`,
      });
    }

    // Deduplicate if idempotencyKey already recorded
    if (input.idempotencyKey) {
      const existingEvent = await this.prisma.shipmentEvent.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
      });
      if (existingEvent && existingEvent.tenantId === user.tenantId) {
        const shipment = await this.prisma.shipment.findFirst({
          where: { id: existingEvent.shipmentId, tenantId: user.tenantId },
        });
        return { shipment, event: existingEvent, deduplicated: true };
      }
    }

    const result = await this.prisma.withTenant(user.tenantId, async (tx) => {
      const shipment = await tx.shipment.findFirst({
        where: { id: shipmentId, tenantId: user.tenantId },
      });
      if (!shipment) {
        throw new NotFoundException({ code: 'SHIPMENT_NOT_FOUND', message: 'Shipment not found' });
      }

      // Enforce location-based access if user has hub/branch restrictions
      if (user.locations.length > 0 && shipment.hubId) {
        const hasHubAccess = user.locations.some(
          (l) => l.locationType === 'HUB' && l.locationId === shipment.hubId,
        );
        if (!hasHubAccess) {
          throw new ForbiddenException({
            code: 'LOCATION_ACCESS_DENIED',
            message: 'You are not authorized to transition shipments assigned to another hub',
          });
        }
      }

      // Releasing from ON_HOLD requires shipments:approve or shipments:update
      if (
        shipment.status === ShipmentStatus.ON_HOLD &&
        input.targetStatus !== ShipmentStatus.CANCELLED &&
        !user.permissions.includes('shipments:approve') &&
        !user.permissions.includes('shipments:update')
      ) {
        throw new ForbiddenException({
          code: 'APPROVAL_REQUIRED',
          message: 'Releasing a shipment from ON_HOLD requires approval permission',
        });
      }

      const allowedNext = this.getAllowedNextStates(shipment.status);
      if (!allowedNext.includes(input.targetStatus)) {
        throw new BadRequestException({
          code: 'INVALID_STATUS_TRANSITION',
          message: `Transition from "${shipment.status}" to "${input.targetStatus}" is not allowed`,
        });
      }

      // Calculate ETA only when sufficient dispatch/transit data exists
      let estimatedDeliveryAt = shipment.estimatedDeliveryAt;
      if (!estimatedDeliveryAt && ETA_ELIGIBLE_STATUSES.has(input.targetStatus)) {
        const setting = await tx.tenantOperationalSetting.findUnique({
          where: { tenantId: user.tenantId },
        });
        const slaHours = setting?.slaTargetHours ?? 48;
        estimatedDeliveryAt = new Date(Date.now() + slaHours * 60 * 60 * 1000);
      }
      if (input.targetStatus === ShipmentStatus.CANCELLED) {
        estimatedDeliveryAt = null;
      }

      const updatedShipment = await tx.shipment.update({
        where: { id: shipment.id },
        data: {
          status: input.targetStatus,
          estimatedDeliveryAt,
          ...(input.assignedAgentName ? { assignedAgentName: input.assignedAgentName.trim() } : {}),
          ...(input.targetStatus === ShipmentStatus.CANCELLED
            ? {
                cancellationReason: input.reason?.trim(),
                cancelledAt: new Date(),
                cancelledById: user.id,
              }
            : {}),
        },
      });

      const description =
        input.description?.trim() ||
        (input.reason
          ? `${input.targetStatus}: ${input.reason.trim()}`
          : `Status updated to ${input.targetStatus}`);

      const event = await tx.shipmentEvent.create({
        data: {
          tenantId: user.tenantId,
          shipmentId: shipment.id,
          eventType: REASON_REQUIRED_STATUSES.has(input.targetStatus)
            ? 'EXCEPTION'
            : 'STATUS_CHANGE',
          previousStatus: shipment.status,
          newStatus: input.targetStatus,
          status: input.targetStatus,
          location: input.location.trim(),
          description: description.slice(0, 255),
          metadata: (input.metadata ?? {}) as Prisma.InputJsonValue,
          idempotencyKey: input.idempotencyKey ?? null,
          actorUserId: user.id,
        },
      });

      await tx.shipmentHistory.create({
        data: {
          tenantId: user.tenantId,
          shipmentId: shipment.id,
          actorUserId: user.id,
          action: 'LIFECYCLE_TRANSITION',
          fieldChanged: 'status',
          oldValue: shipment.status,
          newValue: input.targetStatus,
          notes: input.reason?.trim() ?? description.slice(0, 255),
        },
      });

      if (
        input.targetStatus === ShipmentStatus.DELIVERY_FAILED ||
        input.targetStatus === ShipmentStatus.FAILED_DELIVERY ||
        input.targetStatus === ShipmentStatus.ON_HOLD ||
        input.targetStatus === ShipmentStatus.EXCEPTION ||
        input.targetStatus === ShipmentStatus.RETURN_INITIATED ||
        input.targetStatus === ShipmentStatus.RTO
      ) {
        const exType: ExceptionType =
          input.targetStatus === ShipmentStatus.ON_HOLD
            ? ExceptionType.ON_HOLD
            : input.targetStatus === ShipmentStatus.RETURN_INITIATED ||
                input.targetStatus === ShipmentStatus.RTO
              ? ExceptionType.RTO
              : input.targetStatus === ShipmentStatus.DELIVERY_FAILED ||
                  input.targetStatus === ShipmentStatus.FAILED_DELIVERY
                ? ExceptionType.FAILED_DELIVERY
                : ExceptionType.DELAYED_SHIPMENT;

        await tx.shipmentException.create({
          data: {
            tenantId: user.tenantId,
            shipmentId: shipment.id,
            exceptionType: exType,
            status: ExceptionStatus.OPEN,
            reason: input.reason!.trim(),
            createdById: user.id,
            responsibleUserId: user.id,
          },
        });
      }

      return { shipment: updatedShipment, event, previousStatus: shipment.status };
    });

    // Persist-before-broadcast: emit WebSocket event only after transaction commits
    this.trackingGateway.broadcastLifecycleUpdate(user.tenantId, {
      eventId: result.event.id,
      shipmentId: result.shipment.id,
      trackingNumber: result.shipment.trackingNumber,
      previousStatus: result.previousStatus,
      newStatus: result.shipment.status,
      location: result.event.location,
      description: result.event.description,
      occurredAt: result.event.occurredAt.toISOString(),
    });

    const notifyStatuses = new Set<ShipmentStatus>([
      ShipmentStatus.DISPATCHED,
      ShipmentStatus.IN_TRANSIT,
      ShipmentStatus.OUT_FOR_DELIVERY,
      ShipmentStatus.DELIVERED,
      ShipmentStatus.DELIVERY_FAILED,
      ShipmentStatus.FAILED_DELIVERY,
    ]);
    if (
      this.notificationsService &&
      notifyStatuses.has(result.shipment.status) &&
      result.shipment.receiverPhone
    ) {
      const eventName =
        result.shipment.status === ShipmentStatus.FAILED_DELIVERY
          ? 'DELIVERY_FAILED'
          : result.shipment.status;
      await this.notificationsService
        .enqueueNotification(user.tenantId, {
          event: eventName,
          channel: 'SMS',
          recipient: result.shipment.receiverPhone,
          variables: {
            trackingNumber: result.shipment.trackingNumber,
            destinationCity: result.shipment.destinationCity,
            status: result.shipment.status,
          },
        })
        .catch(() => {});
    }

    const statusSeverity =
      result.shipment.status === ShipmentStatus.DELIVERED
        ? InAppNotificationSeverity.SUCCESS
        : result.shipment.status === ShipmentStatus.FAILED_DELIVERY ||
            result.shipment.status === ShipmentStatus.DELIVERY_FAILED ||
            result.shipment.status === ShipmentStatus.CANCELLED ||
            result.shipment.status === ShipmentStatus.RETURN_INITIATED
          ? InAppNotificationSeverity.WARNING
          : InAppNotificationSeverity.INFO;

    await this.notificationsService?.recordActivity({
      tenantId: user.tenantId,
      actorUserId: user.id,
      event: 'SHIPMENT_STATUS_UPDATED',
      title: `Shipment ${result.shipment.trackingNumber} → ${result.shipment.status.replace(/_/g, ' ')}`,
      message: `Destination: ${result.shipment.destinationCity}.`,
      severity: statusSeverity,
      resourceType: 'Shipment',
      resourceId: result.shipment.id,
      actionUrl: '/app/shipments',
    });

    return { shipment: result.shipment, event: result.event, deduplicated: false };
  }

  async createException(
    user: AuthUserProfile,
    shipmentId: string,
    dto: { exceptionType: ExceptionType; reason: string; responsibleUserId?: string },
  ) {
    return this.prisma.withTenant(user.tenantId, async (tx) => {
      const shipment = await tx.shipment.findFirst({
        where: { id: shipmentId, tenantId: user.tenantId },
      });
      if (!shipment) {
        throw new NotFoundException({ code: 'SHIPMENT_NOT_FOUND', message: 'Shipment not found' });
      }

      const exception = await tx.shipmentException.create({
        data: {
          tenantId: user.tenantId,
          shipmentId: shipment.id,
          exceptionType: dto.exceptionType,
          status: ExceptionStatus.OPEN,
          reason: dto.reason.trim(),
          responsibleUserId: dto.responsibleUserId ?? user.id,
          createdById: user.id,
        },
      });

      await tx.shipmentHistory.create({
        data: {
          tenantId: user.tenantId,
          shipmentId: shipment.id,
          actorUserId: user.id,
          action: 'EXCEPTION_LOGGED',
          newValue: dto.exceptionType,
          notes: dto.reason.trim(),
        },
      });

      return exception;
    });
  }

  async resolveException(
    user: AuthUserProfile,
    shipmentId: string,
    exceptionId: string,
    resolution: string,
  ) {
    return this.prisma.withTenant(user.tenantId, async (tx) => {
      const existing = await tx.shipmentException.findFirst({
        where: { id: exceptionId, shipmentId, tenantId: user.tenantId },
      });
      if (!existing) {
        throw new NotFoundException({
          code: 'EXCEPTION_NOT_FOUND',
          message: 'Exception not found',
        });
      }

      const updated = await tx.shipmentException.update({
        where: { id: existing.id },
        data: {
          status: ExceptionStatus.RESOLVED,
          resolution: resolution.trim(),
          resolvedAt: new Date(),
          responsibleUserId: user.id,
        },
      });

      await tx.shipmentHistory.create({
        data: {
          tenantId: user.tenantId,
          shipmentId,
          actorUserId: user.id,
          action: 'EXCEPTION_RESOLVED',
          oldValue: existing.status,
          newValue: ExceptionStatus.RESOLVED,
          notes: resolution.trim(),
        },
      });

      return updated;
    });
  }
}
