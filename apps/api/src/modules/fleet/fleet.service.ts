import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { MaintenanceStatus, TripStatus, VehicleAvailability } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import type { CreateTripDto, CreateVehicleDto, UpdateVehicleDto } from './dto/fleet.dto';

@Injectable()
export class FleetService {
  constructor(private readonly prisma: PrismaService) {}

  async getDashboard(tenantId: string) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const [totalVehicles, available, assigned, unavailable, maintenance, recentTrips] =
        await Promise.all([
          tx.fleetVehicle.count({ where: { tenantId, isActive: true } }),
          tx.fleetVehicle.count({
            where: { tenantId, isActive: true, availability: VehicleAvailability.AVAILABLE },
          }),
          tx.fleetVehicle.count({
            where: { tenantId, isActive: true, availability: VehicleAvailability.ASSIGNED },
          }),
          tx.fleetVehicle.count({
            where: { tenantId, isActive: true, availability: VehicleAvailability.UNAVAILABLE },
          }),
          tx.fleetVehicle.count({
            where: { tenantId, isActive: true, availability: VehicleAvailability.MAINTENANCE },
          }),
          tx.fleetTrip.findMany({
            where: { tenantId },
            orderBy: { createdAt: 'desc' },
            take: 15,
            include: {
              vehicle: { select: { registrationNumber: true, vehicleType: true } },
              route: { select: { code: true, name: true } },
            },
          }),
        ]);

      return {
        kpis: {
          totalVehicles,
          availableVehicles: available,
          assignedVehicles: assigned,
          unavailableVehicles: unavailable,
          maintenanceVehicles: maintenance,
        },
        recentTrips,
      };
    });
  }

  async listVehicles(tenantId: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.fleetVehicle.findMany({
        where: { tenantId },
        orderBy: { registrationNumber: 'asc' },
        include: {
          assignedRoute: { select: { id: true, code: true, name: true } },
          _count: { select: { trips: true } },
        },
      }),
    );
  }

  async createVehicle(tenantId: string, dto: CreateVehicleDto) {
    const reg = dto.registrationNumber.trim().toUpperCase();
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.fleetVehicle.findFirst({
        where: { tenantId, registrationNumber: reg },
      });
      if (existing) {
        throw new ConflictException({
          code: 'VEHICLE_EXISTS',
          message: `Vehicle "${reg}" already exists`,
        });
      }
      return tx.fleetVehicle.create({
        data: {
          tenantId,
          registrationNumber: reg,
          vehicleType: dto.vehicleType.trim(),
          capacityLbs: dto.capacityLbs,
          assignedDriverName: dto.assignedDriverName?.trim() || null,
          assignedDriverPhone: dto.assignedDriverPhone?.trim() || null,
          assignedRouteId: dto.assignedRouteId || null,
          availability: dto.assignedRouteId
            ? VehicleAvailability.ASSIGNED
            : VehicleAvailability.AVAILABLE,
        },
      });
    });
  }

  async updateVehicle(tenantId: string, vehicleId: string, dto: UpdateVehicleDto) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.fleetVehicle.findFirst({ where: { id: vehicleId, tenantId } });
      if (!existing) {
        throw new NotFoundException({ code: 'VEHICLE_NOT_FOUND', message: 'Vehicle not found' });
      }
      return tx.fleetVehicle.update({
        where: { id: existing.id },
        data: {
          availability: (dto.availability as VehicleAvailability) ?? existing.availability,
          maintenanceStatus:
            (dto.maintenanceStatus as MaintenanceStatus) ?? existing.maintenanceStatus,
          assignedDriverName:
            dto.assignedDriverName !== undefined
              ? dto.assignedDriverName.trim() || null
              : existing.assignedDriverName,
          assignedDriverPhone:
            dto.assignedDriverPhone !== undefined
              ? dto.assignedDriverPhone.trim() || null
              : existing.assignedDriverPhone,
          assignedRouteId:
            dto.assignedRouteId !== undefined
              ? dto.assignedRouteId || null
              : existing.assignedRouteId,
          isActive: dto.isActive ?? existing.isActive,
        },
      });
    });
  }

  async createTrip(tenantId: string, dto: CreateTripDto) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const vehicle = await tx.fleetVehicle.findFirst({
        where: { id: dto.vehicleId, tenantId, isActive: true },
      });
      if (!vehicle) {
        throw new NotFoundException({
          code: 'VEHICLE_NOT_FOUND',
          message: 'Active vehicle not found',
        });
      }

      const trip = await tx.fleetTrip.create({
        data: {
          tenantId,
          vehicleId: vehicle.id,
          routeId: dto.routeId || vehicle.assignedRouteId || null,
          driverName: dto.driverName.trim(),
          status: TripStatus.IN_PROGRESS,
          startedAt: new Date(),
          notes: dto.notes?.trim() || null,
        },
      });

      await tx.fleetVehicle.update({
        where: { id: vehicle.id },
        data: {
          availability: VehicleAvailability.ASSIGNED,
          assignedDriverName: dto.driverName.trim(),
        },
      });

      return trip;
    });
  }
}
