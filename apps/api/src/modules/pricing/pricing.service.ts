import { Injectable, NotFoundException } from '@nestjs/common';
import { ChargeType } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import {
  CalculateChargeDto,
  CreateAdditionalChargeDto,
  CreateRateCardDto,
} from './dto/pricing.dto';

export interface PricingBreakdown {
  currency: 'USD';
  rateCard: {
    id: string;
    code: string;
    name: string;
    version: number;
    serviceType: string;
  };
  actualWeightLbs: number;
  volumetricWeightLbs: number;
  billableWeightLbs: number;
  baseRateUsd: number;
  weightChargeUsd: number;
  freightUsd: number;
  additionalCharges: Array<{
    code: string;
    name: string;
    chargeType: string;
    rateOrAmount: number;
    computedUsd: number;
  }>;
  additionalTotalUsd: number;
  subtotalUsd: number;
  taxRatePercent: number;
  taxUsd: number;
  totalUsd: number;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

@Injectable()
export class PricingService {
  constructor(private readonly prisma: PrismaService) {}

  async listRateCards(tenantId: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.pricingRateCard.findMany({
        where: { tenantId },
        orderBy: [{ code: 'asc' }, { version: 'desc' }],
      }),
    );
  }

  async createRateCard(tenantId: string, dto: CreateRateCardDto) {
    const code = dto.code.trim().toUpperCase();
    return this.prisma.withTenant(tenantId, async (tx) => {
      const latest = await tx.pricingRateCard.findFirst({
        where: { tenantId, code },
        orderBy: { version: 'desc' },
      });
      const nextVersion = latest ? latest.version + 1 : 1;

      return tx.pricingRateCard.create({
        data: {
          tenantId,
          code,
          name: dto.name.trim(),
          version: nextVersion,
          serviceType: dto.serviceType,
          originZoneCode: dto.originZoneCode?.trim().toUpperCase() || null,
          destinationZoneCode: dto.destinationZoneCode?.trim().toUpperCase() || null,
          baseRateUsd: dto.baseRateUsd,
          perLbRateUsd: dto.perLbRateUsd,
          minWeightLbs: dto.minWeightLbs ?? 1,
          taxRatePercent: dto.taxRatePercent ?? 8.25,
          effectiveFrom: dto.effectiveFrom ? new Date(dto.effectiveFrom) : new Date(),
          effectiveTo: dto.effectiveTo ? new Date(dto.effectiveTo) : null,
          isActive: dto.isActive ?? true,
        },
      });
    });
  }

  async listAdditionalCharges(tenantId: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.pricingAdditionalCharge.findMany({
        where: { tenantId },
        orderBy: { code: 'asc' },
      }),
    );
  }

  async createAdditionalCharge(tenantId: string, dto: CreateAdditionalChargeDto) {
    const code = dto.code.trim().toUpperCase();
    return this.prisma.withTenant(tenantId, async (tx) => {
      return tx.pricingAdditionalCharge.upsert({
        where: { tenantId_code: { tenantId, code } },
        update: {
          name: dto.name.trim(),
          chargeType: dto.chargeType,
          amountUsd: dto.amountUsd,
          isActive: dto.isActive ?? true,
        },
        create: {
          tenantId,
          code,
          name: dto.name.trim(),
          chargeType: dto.chargeType,
          amountUsd: dto.amountUsd,
          isActive: dto.isActive ?? true,
        },
      });
    });
  }

  async calculateCharge(tenantId: string, dto: CalculateChargeDto): Promise<PricingBreakdown> {
    const asOf = dto.asOfDate ? new Date(dto.asOfDate) : new Date();
    const originZone = dto.originZoneCode?.trim().toUpperCase() || null;
    const destZone = dto.destinationZoneCode?.trim().toUpperCase() || null;

    return this.prisma.withTenant(tenantId, async (tx) => {
      const candidates = await tx.pricingRateCard.findMany({
        where: {
          tenantId,
          serviceType: dto.serviceType,
          isActive: true,
          effectiveFrom: { lte: asOf },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: asOf } }],
        },
        orderBy: [{ version: 'desc' }, { createdAt: 'desc' }],
      });

      const scored = candidates
        .filter((card) => {
          const originOk = !card.originZoneCode || card.originZoneCode === originZone;
          const destOk = !card.destinationZoneCode || card.destinationZoneCode === destZone;
          return originOk && destOk;
        })
        .sort((a, b) => {
          const scoreA = (a.originZoneCode ? 1 : 0) + (a.destinationZoneCode ? 1 : 0);
          const scoreB = (b.originZoneCode ? 1 : 0) + (b.destinationZoneCode ? 1 : 0);
          if (scoreB !== scoreA) return scoreB - scoreA;
          return b.version - a.version;
        });

      const rateCard = scored[0];
      if (!rateCard) {
        throw new NotFoundException(`No active rate card found for service ${dto.serviceType}`);
      }

      const volumetricWeightLbs =
        dto.lengthIn && dto.widthIn && dto.heightIn
          ? round2((dto.lengthIn * dto.widthIn * dto.heightIn) / 139)
          : 0;
      const minWeightLbs = Number(rateCard.minWeightLbs);
      const billableWeightLbs = round2(Math.max(dto.weightLbs, volumetricWeightLbs, minWeightLbs));

      const baseRateUsd = round2(Number(rateCard.baseRateUsd));
      const perLbRateUsd = Number(rateCard.perLbRateUsd);
      const weightChargeUsd = round2(billableWeightLbs * perLbRateUsd);
      const freightUsd = round2(baseRateUsd + weightChargeUsd);

      const requestedCodes = (dto.additionalChargeCodes ?? []).map((c) => c.trim().toUpperCase());
      const chargeRows = requestedCodes.length
        ? await tx.pricingAdditionalCharge.findMany({
            where: {
              tenantId,
              isActive: true,
              code: { in: requestedCodes },
            },
          })
        : [];

      const additionalCharges = chargeRows.map((ch) => {
        const val = Number(ch.amountUsd);
        const computedUsd =
          ch.chargeType === ChargeType.PERCENT_OF_FREIGHT
            ? round2(freightUsd * (val / 100))
            : round2(val);
        return {
          code: ch.code,
          name: ch.name,
          chargeType: ch.chargeType,
          rateOrAmount: val,
          computedUsd,
        };
      });

      const additionalTotalUsd = round2(
        additionalCharges.reduce((sum, item) => sum + item.computedUsd, 0),
      );
      const subtotalUsd = round2(freightUsd + additionalTotalUsd);
      const taxRatePercent = Number(rateCard.taxRatePercent);
      const taxUsd = round2(subtotalUsd * (taxRatePercent / 100));
      const totalUsd = round2(subtotalUsd + taxUsd);

      return {
        currency: 'USD',
        rateCard: {
          id: rateCard.id,
          code: rateCard.code,
          name: rateCard.name,
          version: rateCard.version,
          serviceType: rateCard.serviceType,
        },
        actualWeightLbs: dto.weightLbs,
        volumetricWeightLbs,
        billableWeightLbs,
        baseRateUsd,
        weightChargeUsd,
        freightUsd,
        additionalCharges,
        additionalTotalUsd,
        subtotalUsd,
        taxRatePercent,
        taxUsd,
        totalUsd,
      };
    });
  }
}
