import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { HubActionType, LocationType, ShipmentStatus } from '@prisma/client';
import type { AuthUserProfile } from '@logistics/shared-types';
import { PrismaService } from '../../database/prisma.service';
import type { CreateHubDto, HubOperationDto, UpdateHubDto } from './dto/hub.dto';

@Injectable()
export class HubsService {
  constructor(private readonly prisma: PrismaService) {}

  async listHubs(user: AuthUserProfile) {
    const restrictedHubIds = user.locations
      .filter((l) => l.locationType === 'HUB')
      .map((l) => l.locationId);

    return this.prisma.withTenant(user.tenantId, (tx) =>
      tx.hub.findMany({
        where: {
          tenantId: user.tenantId,
          ...(restrictedHubIds.length > 0 ? { id: { in: restrictedHubIds } } : {}),
        },
        orderBy: { name: 'asc' },
        include: {
          _count: { select: { zones: true, transfersFrom: true, transfersTo: true } },
        },
      }),
    );
  }

  async getHubDetail(tenantId: string, hubId: string) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const hub = await tx.hub.findFirst({
        where: { id: hubId, tenantId },
        include: { zones: true },
      });
      if (!hub) {
        throw new NotFoundException({ code: 'HUB_NOT_FOUND', message: 'Hub not found' });
      }

      const [staff, transfers] = await Promise.all([
        tx.userLocationAssignment.findMany({
          where: { tenantId, locationType: LocationType.HUB, locationId: hubId },
          include: {
            user: { select: { id: true, firstName: true, lastName: true, email: true } },
          },
        }),
        tx.hubTransfer.findMany({
          where: { tenantId, OR: [{ fromHubId: hubId }, { toHubId: hubId }] },
          orderBy: { occurredAt: 'desc' },
          take: 25,
          include: {
            fromHub: { select: { code: true, name: true } },
            toHub: { select: { code: true, name: true } },
          },
        }),
      ]);

      return { ...hub, staff, transfers };
    });
  }

  async createHub(tenantId: string, actorUserId: string, dto: CreateHubDto) {
    const code = dto.code.trim().toUpperCase();
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.hub.findFirst({ where: { tenantId, code } });
      if (existing) {
        throw new ConflictException({
          code: 'HUB_CODE_EXISTS',
          message: `Hub code "${code}" exists`,
        });
      }

      const hub = await tx.hub.create({
        data: {
          tenantId,
          branchId: dto.branchId || null,
          code,
          name: dto.name.trim(),
          hubType: dto.hubType,
          addressLine1: dto.addressLine1.trim(),
          city: dto.city.trim(),
          state: dto.state.trim(),
          postalCode: dto.postalCode.trim(),
          phone: dto.phone?.trim() || null,
          email: dto.email?.trim().toLowerCase() || null,
          capacityParcels: dto.capacityParcels ?? null,
          latitude: dto.latitude ?? null,
          longitude: dto.longitude ?? null,
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          actorUserId,
          action: 'HUB_CREATED',
          resourceType: 'Hub',
          resourceId: hub.id,
        },
      });
      return hub;
    });
  }

  async updateHub(tenantId: string, actorUserId: string, hubId: string, dto: UpdateHubDto) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.hub.findFirst({ where: { id: hubId, tenantId } });
      if (!existing) {
        throw new NotFoundException({ code: 'HUB_NOT_FOUND', message: 'Hub not found' });
      }
      const updated = await tx.hub.update({
        where: { id: existing.id },
        data: {
          name: dto.name?.trim() ?? existing.name,
          phone: dto.phone !== undefined ? dto.phone.trim() || null : existing.phone,
          capacityParcels: dto.capacityParcels ?? existing.capacityParcels,
          isActive: dto.isActive ?? existing.isActive,
        },
      });
      await tx.auditLog.create({
        data: {
          tenantId,
          actorUserId,
          action: 'HUB_UPDATED',
          resourceType: 'Hub',
          resourceId: updated.id,
        },
      });
      return updated;
    });
  }

  async executeHubOperation(
    tenantId: string,
    actorUserId: string,
    hubId: string,
    dto: HubOperationDto,
  ) {
    if (dto.actionType === 'TRANSFER' && !dto.toHubId) {
      throw new BadRequestException({
        code: 'DESTINATION_HUB_REQUIRED',
        message: 'Destination hub (toHubId) is required for hub-to-hub transfer',
      });
    }

    return this.prisma.withTenant(tenantId, async (tx) => {
      const [hub, shipment] = await Promise.all([
        tx.hub.findFirst({ where: { id: hubId, tenantId } }),
        tx.shipment.findFirst({ where: { id: dto.shipmentId, tenantId } }),
      ]);
      if (!hub) throw new NotFoundException({ code: 'HUB_NOT_FOUND', message: 'Hub not found' });
      if (!shipment) {
        throw new NotFoundException({ code: 'SHIPMENT_NOT_FOUND', message: 'Shipment not found' });
      }

      let nextStatus: ShipmentStatus = shipment.status;
      let nextHubId = hub.id;

      if (dto.actionType === 'RECEIVE') {
        nextStatus = ShipmentStatus.RECEIVED_AT_HUB;
      } else if (dto.actionType === 'DISPATCH') {
        nextStatus = ShipmentStatus.DISPATCHED;
      } else if (dto.actionType === 'TRANSFER' && dto.toHubId) {
        const destHub = await tx.hub.findFirst({ where: { id: dto.toHubId, tenantId } });
        if (!destHub) {
          throw new NotFoundException({
            code: 'DEST_HUB_NOT_FOUND',
            message: 'Destination hub not found',
          });
        }
        nextStatus = ShipmentStatus.IN_TRANSIT;
        nextHubId = destHub.id;
      }

      const transfer = await tx.hubTransfer.create({
        data: {
          tenantId,
          shipmentId: shipment.id,
          fromHubId: hub.id,
          toHubId: dto.toHubId || null,
          actionType: dto.actionType as HubActionType,
          actorUserId,
          notes: dto.notes?.trim() || null,
        },
      });

      await tx.shipment.update({
        where: { id: shipment.id },
        data: { status: nextStatus, hubId: nextHubId },
      });

      await tx.shipmentEvent.create({
        data: {
          tenantId,
          shipmentId: shipment.id,
          eventType: `HUB_${dto.actionType}`,
          previousStatus: shipment.status,
          newStatus: nextStatus,
          status: nextStatus,
          location: `${hub.name} (${hub.code})`,
          description: dto.notes?.trim() || `Hub operation: ${dto.actionType}`,
          actorUserId,
        },
      });

      return transfer;
    });
  }
}
