import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import type {
  CreateHubRouteDto,
  CreateZoneDto,
  UpdateHubRouteDto,
  UpdateZoneDto,
} from './dto/zone.dto';

@Injectable()
export class ZonesService {
  constructor(private readonly prisma: PrismaService) {}

  async listZones(tenantId: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.deliveryZone.findMany({
        where: { tenantId },
        orderBy: { name: 'asc' },
        include: { hub: { select: { id: true, code: true, name: true } } },
      }),
    );
  }

  async createZone(tenantId: string, dto: CreateZoneDto) {
    const code = dto.code.trim().toUpperCase();
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.deliveryZone.findFirst({ where: { tenantId, code } });
      if (existing) {
        throw new ConflictException({ code: 'ZONE_CODE_EXISTS', message: `Zone "${code}" exists` });
      }
      return tx.deliveryZone.create({
        data: {
          tenantId,
          code,
          name: dto.name.trim(),
          hubId: dto.hubId || null,
          postalCodes: dto.postalCodes.map((p) => p.trim()).filter(Boolean),
          supportedServices: dto.supportedServices.map((s) => s.trim().toUpperCase()),
          assignedAgentIds: dto.assignedAgentIds ?? [],
          boundaryGeoJson: (dto.boundaryGeoJson ?? undefined) as Prisma.InputJsonValue | undefined,
        },
      });
    });
  }

  async updateZone(tenantId: string, zoneId: string, dto: UpdateZoneDto) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.deliveryZone.findFirst({ where: { id: zoneId, tenantId } });
      if (!existing)
        throw new NotFoundException({ code: 'ZONE_NOT_FOUND', message: 'Zone not found' });

      return tx.deliveryZone.update({
        where: { id: existing.id },
        data: {
          name: dto.name?.trim() ?? existing.name,
          hubId: dto.hubId !== undefined ? dto.hubId || null : existing.hubId,
          postalCodes: dto.postalCodes
            ? dto.postalCodes.map((p) => p.trim()).filter(Boolean)
            : existing.postalCodes,
          supportedServices: dto.supportedServices
            ? dto.supportedServices.map((s) => s.trim().toUpperCase())
            : existing.supportedServices,
          assignedAgentIds: dto.assignedAgentIds ?? existing.assignedAgentIds,
          isActive: dto.isActive ?? existing.isActive,
        },
      });
    });
  }

  async checkServiceability(tenantId: string, postalCode: string, service?: string) {
    const cleanPostal = postalCode.trim();
    const zones = await this.prisma.withTenant(tenantId, (tx) =>
      tx.deliveryZone.findMany({
        where: {
          tenantId,
          isActive: true,
          postalCodes: { has: cleanPostal },
        },
        include: { hub: { select: { id: true, code: true, name: true, city: true } } },
      }),
    );

    const requestedService = service?.trim().toUpperCase();
    const matchingZones = requestedService
      ? zones.filter((z) => z.supportedServices.includes(requestedService))
      : zones;

    return {
      postalCode: cleanPostal,
      requestedService: requestedService ?? null,
      serviceable: matchingZones.length > 0,
      zones: matchingZones,
    };
  }

  async listRoutes(tenantId: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.hubRoute.findMany({
        where: { tenantId },
        orderBy: { name: 'asc' },
        include: {
          originHub: {
            select: { id: true, code: true, name: true, latitude: true, longitude: true },
          },
          destinationHub: {
            select: { id: true, code: true, name: true, latitude: true, longitude: true },
          },
        },
      }),
    );
  }

  async createRoute(tenantId: string, dto: CreateHubRouteDto) {
    if (dto.originHubId === dto.destinationHubId) {
      throw new BadRequestException({
        code: 'SAME_ORIGIN_DEST_HUB',
        message: 'Origin hub and destination hub must be different',
      });
    }
    const code = dto.code.trim().toUpperCase();
    return this.prisma.withTenant(tenantId, async (tx) => {
      const [originHub, destinationHub] = await Promise.all([
        tx.hub.findFirst({ where: { id: dto.originHubId, tenantId }, select: { id: true } }),
        tx.hub.findFirst({ where: { id: dto.destinationHubId, tenantId }, select: { id: true } }),
      ]);
      if (!originHub || !destinationHub) {
        throw new BadRequestException({
          code: 'INVALID_HUB',
          message: 'Origin and destination hubs must exist for this tenant',
        });
      }
      const existing = await tx.hubRoute.findFirst({ where: { tenantId, code } });
      if (existing) {
        throw new ConflictException({
          code: 'ROUTE_CODE_EXISTS',
          message: `Route "${code}" exists`,
        });
      }
      return tx.hubRoute.create({
        data: {
          tenantId,
          code,
          name: dto.name.trim(),
          originHubId: dto.originHubId,
          destinationHubId: dto.destinationHubId,
          transitHours: dto.transitHours,
          distanceMiles: dto.distanceMiles ?? null,
          transportMode: dto.transportMode,
        },
      });
    });
  }

  async updateRoute(tenantId: string, routeId: string, dto: UpdateHubRouteDto) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.hubRoute.findFirst({ where: { id: routeId, tenantId } });
      if (!existing)
        throw new NotFoundException({ code: 'ROUTE_NOT_FOUND', message: 'Route not found' });

      return tx.hubRoute.update({
        where: { id: existing.id },
        data: {
          transitHours: dto.transitHours ?? existing.transitHours,
          isActive: dto.isActive ?? existing.isActive,
        },
      });
    });
  }
}
