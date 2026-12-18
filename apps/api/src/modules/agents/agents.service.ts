import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AssignmentStatus, PickupStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import type { CreateAgentDto, UpdateAgentDto } from './dto/agent.dto';

@Injectable()
export class AgentsService {
  constructor(private readonly prisma: PrismaService) {}

  async listAgents(tenantId: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.deliveryAgent.findMany({
        where: { tenantId },
        orderBy: { fullName: 'asc' },
        include: {
          _count: {
            select: {
              assignments: { where: { isActive: true } },
              attempts: true,
              pods: true,
            },
          },
        },
      }),
    );
  }

  async getAgentDetail(tenantId: string, agentId: string) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const agent = await tx.deliveryAgent.findFirst({
        where: { id: agentId, tenantId },
        include: {
          assignments: {
            orderBy: { assignedAt: 'desc' },
            take: 25,
            include: {
              shipment: { select: { trackingNumber: true, status: true, destinationCity: true } },
            },
          },
          attempts: { orderBy: { attemptedAt: 'desc' }, take: 25 },
        },
      });
      if (!agent) {
        throw new NotFoundException({
          code: 'AGENT_NOT_FOUND',
          message: 'Delivery agent not found',
        });
      }
      const completed = await tx.deliveryAssignment.count({
        where: { tenantId, agentId, status: AssignmentStatus.COMPLETED },
      });
      const failed = await tx.deliveryAttempt.count({
        where: { tenantId, agentId, outcome: 'FAILED' },
      });
      return {
        ...agent,
        performance: { completedDeliveries: completed, failedAttempts: failed },
      };
    });
  }

  async createAgent(tenantId: string, actorUserId: string, dto: CreateAgentDto) {
    const agentCode = dto.agentCode.trim().toUpperCase();
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.deliveryAgent.findFirst({ where: { tenantId, agentCode } });
      if (existing) {
        throw new ConflictException({
          code: 'AGENT_CODE_EXISTS',
          message: `Agent code "${agentCode}" already exists`,
        });
      }
      const created = await tx.deliveryAgent.create({
        data: {
          tenantId,
          agentCode,
          userId: dto.userId || null,
          fullName: dto.fullName.trim(),
          phone: dto.phone.trim(),
          email: dto.email?.trim().toLowerCase() || null,
          hubId: dto.hubId || null,
          zoneName: dto.zoneName?.trim() || null,
          vehicleType: dto.vehicleType?.trim() || null,
        },
      });
      await tx.auditLog.create({
        data: {
          tenantId,
          actorUserId,
          action: 'AGENT_CREATED',
          resourceType: 'DeliveryAgent',
          resourceId: created.id,
        },
      });
      return created;
    });
  }

  async updateAgent(tenantId: string, actorUserId: string, agentId: string, dto: UpdateAgentDto) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.deliveryAgent.findFirst({ where: { id: agentId, tenantId } });
      if (!existing) {
        throw new NotFoundException({
          code: 'AGENT_NOT_FOUND',
          message: 'Delivery agent not found',
        });
      }
      const updated = await tx.deliveryAgent.update({
        where: { id: existing.id },
        data: {
          userId: dto.userId !== undefined ? dto.userId || null : existing.userId,
          fullName: dto.fullName?.trim() ?? existing.fullName,
          phone: dto.phone?.trim() ?? existing.phone,
          hubId: dto.hubId !== undefined ? dto.hubId || null : existing.hubId,
          zoneName: dto.zoneName !== undefined ? dto.zoneName.trim() || null : existing.zoneName,
          vehicleType:
            dto.vehicleType !== undefined ? dto.vehicleType.trim() || null : existing.vehicleType,
          availability: dto.availability ?? existing.availability,
          isActive: dto.isActive ?? existing.isActive,
        },
      });
      await tx.auditLog.create({
        data: {
          tenantId,
          actorUserId,
          action: 'AGENT_UPDATED',
          resourceType: 'DeliveryAgent',
          resourceId: updated.id,
        },
      });
      return updated;
    });
  }

  async getMyDashboard(tenantId: string, userId: string) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const agent = await tx.deliveryAgent.findFirst({
        where: { tenantId, userId, isActive: true },
      });

      if (!agent) {
        return {
          agent: null,
          summary: {
            pendingPickups: 0,
            pendingDeliveries: 0,
            completedDeliveries: 0,
            failedDeliveries: 0,
          },
          pickups: [],
          deliveries: [],
        };
      }

      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);

      const [pickups, deliveries, completedDeliveries, failedDeliveries] = await Promise.all([
        tx.pickupRequest.findMany({
          where: {
            tenantId,
            assignedAgentId: agent.id,
            status: { in: [PickupStatus.SCHEDULED, PickupStatus.ASSIGNED] },
          },
          orderBy: { scheduledAt: 'asc' },
        }),
        tx.deliveryAssignment.findMany({
          where: { tenantId, agentId: agent.id, isActive: true },
          orderBy: { assignedAt: 'desc' },
          include: {
            shipment: {
              select: {
                id: true,
                trackingNumber: true,
                status: true,
                receiverName: true,
                receiverPhone: true,
                destinationAddress: true,
                destinationCity: true,
                paymentType: true,
                codAmountUsd: true,
              },
            },
          },
        }),
        tx.deliveryAssignment.count({
          where: {
            tenantId,
            agentId: agent.id,
            status: AssignmentStatus.COMPLETED,
            completedAt: { gte: startOfDay },
          },
        }),
        tx.deliveryAttempt.count({
          where: {
            tenantId,
            agentId: agent.id,
            outcome: 'FAILED',
            attemptedAt: { gte: startOfDay },
          },
        }),
      ]);

      return {
        agent,
        summary: {
          pendingPickups: pickups.length,
          pendingDeliveries: deliveries.length,
          completedDeliveries,
          failedDeliveries,
        },
        pickups,
        deliveries,
      };
    });
  }
}
