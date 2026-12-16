import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  BillingInterval,
  CodStatus,
  InAppNotificationSeverity,
  InvoiceStatus,
  PaymentTxStatus,
  Prisma,
  SubscriptionStatus,
} from '@prisma/client';
import type Stripe from 'stripe';
import { PrismaService } from '../../database/prisma.service';
import { SequenceService } from '../../database/sequence.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PricingService } from '../pricing/pricing.service';
import {
  CreateInvoiceDto,
  InitiatePaymentDto,
  PaymentWebhookDto,
  RecordCodCollectionDto,
  SettleCodDto,
} from './dto/billing.dto';
import { PaymentAdapterService } from './payment-adapter.service';
import { StripeGatewayService } from './stripe-gateway.service';
import { renderThemedInvoicePdf } from './invoice-pdf.util';

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sequences: SequenceService,
    private readonly pricingService: PricingService,
    private readonly paymentAdapter: PaymentAdapterService,
    @Optional() private readonly stripeGateway?: StripeGatewayService,
    @Optional() private readonly notificationsService?: NotificationsService,
  ) {}

  getGatewayStatus() {
    return {
      stripeConfigured: Boolean(this.stripeGateway?.isConfigured()),
    };
  }

  async getFinancialSummary(tenantId: string) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const [
        paidAgg,
        issuedAgg,
        codPendingAgg,
        codCollectedAgg,
        codSettledAgg,
        invoiceCounts,
        recentInvoices,
        recentSettlements,
      ] = await Promise.all([
        tx.shipmentInvoice.aggregate({
          where: { tenantId, status: InvoiceStatus.PAID },
          _sum: { totalUsd: true },
          _count: true,
        }),
        tx.shipmentInvoice.aggregate({
          where: { tenantId, status: InvoiceStatus.ISSUED },
          _sum: { totalUsd: true },
          _count: true,
        }),
        tx.codRecord.aggregate({
          where: { tenantId, status: CodStatus.PENDING },
          _sum: { codAmountUsd: true },
          _count: true,
        }),
        tx.codRecord.aggregate({
          where: { tenantId, status: CodStatus.COLLECTED },
          _sum: { collectedAmountUsd: true },
          _count: true,
        }),
        tx.codRecord.aggregate({
          where: { tenantId, status: CodStatus.SETTLED },
          _sum: { collectedAmountUsd: true },
          _count: true,
        }),
        tx.shipmentInvoice.groupBy({
          by: ['status'],
          where: { tenantId },
          _count: true,
        }),
        tx.shipmentInvoice.findMany({
          where: { tenantId },
          orderBy: { issuedAt: 'desc' },
          take: 10,
          include: { customer: { select: { id: true, name: true, customerCode: true } } },
        }),
        tx.codSettlement.findMany({
          where: { tenantId },
          orderBy: { settledAt: 'desc' },
          take: 10,
        }),
      ]);

      return {
        currency: 'USD',
        shipmentRevenueUsd: Number(paidAgg._sum.totalUsd ?? 0),
        outstandingInvoicesUsd: Number(issuedAgg._sum.totalUsd ?? 0),
        paidInvoiceCount: paidAgg._count,
        openInvoiceCount: issuedAgg._count,
        codPendingUsd: Number(codPendingAgg._sum.codAmountUsd ?? 0),
        codCollectedUnsettledUsd: Number(codCollectedAgg._sum.collectedAmountUsd ?? 0),
        codSettledUsd: Number(codSettledAgg._sum.collectedAmountUsd ?? 0),
        invoiceStatusBreakdown: invoiceCounts.map((row) => ({
          status: row.status,
          count: row._count,
        })),
        recentInvoices,
        recentSettlements,
      };
    });
  }

  async listInvoices(tenantId: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.shipmentInvoice.findMany({
        where: { tenantId },
        include: {
          customer: { select: { id: true, name: true, customerCode: true } },
          payments: { orderBy: { createdAt: 'desc' }, take: 5 },
        },
        orderBy: { issuedAt: 'desc' },
        take: 100,
      }),
    );
  }

  async createInvoice(tenantId: string, dto: CreateInvoiceDto) {
    const shipment = await this.prisma.withTenant(tenantId, (tx) =>
      tx.shipment.findFirst({
        where: { id: dto.shipmentId, tenantId },
      }),
    );
    if (!shipment) {
      throw new NotFoundException('Shipment not found');
    }

    let subtotalUsd = dto.subtotalUsd;
    let taxRatePercent = dto.taxRatePercent ?? 8.25;

    if (subtotalUsd === undefined) {
      const breakdown = await this.pricingService.calculateCharge(tenantId, {
        serviceType: shipment.selectedService,
        weightLbs: Number(shipment.weightLbs || 1),
      });
      subtotalUsd = breakdown.subtotalUsd;
      taxRatePercent = breakdown.taxRatePercent;
    }

    const taxUsd = round2(subtotalUsd * (taxRatePercent / 100));
    const totalUsd = round2(subtotalUsd + taxUsd);

    const invoice = await this.prisma.withTenant(tenantId, async (tx) => {
      const seq = await this.sequences.nextSequence(tx, tenantId, 'INVOICE');
      const invoiceNumber = this.sequences.formatInvoiceNumber(seq);

      return tx.shipmentInvoice.create({
        data: {
          tenantId,
          invoiceNumber,
          shipmentId: shipment.id,
          customerId: dto.customerId ?? shipment.customerId ?? null,
          currency: 'USD',
          subtotalUsd,
          taxUsd,
          totalUsd,
          status: InvoiceStatus.ISSUED,
          dueAt: dto.dueAt ? new Date(dto.dueAt) : null,
        },
        include: {
          customer: { select: { id: true, name: true, customerCode: true } },
        },
      });
    });

    await this.notificationsService?.recordActivity({
      tenantId,
      event: 'INVOICE_CREATED',
      title: `Invoice ${invoice.invoiceNumber} Issued`,
      message: `Issued for $${Number(invoice.totalUsd).toFixed(2)} USD.`,
      severity: InAppNotificationSeverity.INFO,
      resourceType: 'ShipmentInvoice',
      resourceId: invoice.id,
      actionUrl: '/app/billing',
    });

    return invoice;
  }

  async generateInvoicePdf(tenantId: string, invoiceId: string): Promise<Buffer> {
    const invoice = await this.prisma.withTenant(tenantId, async (tx) => {
      const row = await tx.shipmentInvoice.findFirst({
        where: { id: invoiceId, tenantId },
        include: {
          customer: true,
          tenant: { include: { branding: { select: { displayName: true } } } },
        },
      });
      if (!row) throw new NotFoundException('Invoice not found');
      return row;
    });

    const billedToLines = invoice.customer
      ? [
          `${invoice.customer.name} (${invoice.customer.customerCode})`,
          ...(invoice.customer.taxId ? [`EIN / Tax ID: ${invoice.customer.taxId}`] : []),
        ]
      : ['Walk-in / Shipment Billing'];

    const issuerName = invoice.tenant.branding?.displayName || invoice.tenant.name;
    return renderThemedInvoicePdf({
      issuerName,
      subtitle: 'TAX INVOICE / SHIPMENT BILLING STATEMENT',
      invoiceNumber: invoice.invoiceNumber,
      status: invoice.status,
      issuedDate: invoice.issuedAt.toISOString().slice(0, 10),
      billedToTitle: 'Billed To',
      billedToLines,
      lineItems: [
        {
          description: `Shipment Logistics Services (${invoice.invoiceNumber})`,
          qty: '1',
          unitPriceUsd: Number(invoice.subtotalUsd),
          totalUsd: Number(invoice.subtotalUsd),
        },
      ],
      subtotalUsd: Number(invoice.subtotalUsd),
      taxUsd: Number(invoice.taxUsd),
      totalUsd: Number(invoice.totalUsd),
      footerNote: `${invoice.tenant.name} · Shipment Billing Statement · All amounts in USD`,
    });
  }

  async listCodRecords(tenantId: string) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const [records, settlements] = await Promise.all([
        tx.codRecord.findMany({
          where: { tenantId },
          include: { settlement: true },
          orderBy: { createdAt: 'desc' },
          take: 100,
        }),
        tx.codSettlement.findMany({
          where: { tenantId },
          orderBy: { settledAt: 'desc' },
          take: 50,
        }),
      ]);
      return { records, settlements };
    });
  }

  async collectCod(tenantId: string, dto: RecordCodCollectionDto) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const shipment = await tx.shipment.findFirst({
        where: { id: dto.shipmentId, tenantId },
      });
      if (!shipment) {
        throw new NotFoundException('Shipment not found');
      }
      if (shipment.paymentType !== 'COD') {
        throw new BadRequestException('Shipment is not a Cash-on-Delivery shipment');
      }

      const existing = await tx.codRecord.findUnique({
        where: { shipmentId: shipment.id },
      });
      if (existing && existing.status === CodStatus.SETTLED) {
        throw new BadRequestException('COD record is already settled');
      }

      const codAmountUsd = Number(shipment.codAmountUsd ?? dto.collectedAmountUsd);
      return tx.codRecord.upsert({
        where: { shipmentId: shipment.id },
        update: {
          collectedAmountUsd: dto.collectedAmountUsd,
          status: CodStatus.COLLECTED,
          collectedAt: new Date(),
          notes: dto.notes?.trim() || null,
        },
        create: {
          tenantId,
          shipmentId: shipment.id,
          codAmountUsd,
          collectedAmountUsd: dto.collectedAmountUsd,
          status: CodStatus.COLLECTED,
          collectedAt: new Date(),
          notes: dto.notes?.trim() || null,
        },
      });
    });
  }

  async settleCod(tenantId: string, userId: string, dto: SettleCodDto) {
    const settlement = await this.prisma.withTenant(tenantId, async (tx) => {
      const records = await tx.codRecord.findMany({
        where: {
          tenantId,
          id: { in: dto.codRecordIds },
        },
      });

      if (records.length !== dto.codRecordIds.length) {
        throw new NotFoundException('One or more COD records were not found');
      }
      const invalid = records.find((r) => r.status !== CodStatus.COLLECTED);
      if (invalid) {
        throw new BadRequestException(
          `COD record ${invalid.id} must be COLLECTED before settlement`,
        );
      }

      const totalAmountUsd = round2(
        records.reduce((sum, r) => sum + Number(r.collectedAmountUsd), 0),
      );
      const seq = await this.sequences.nextSequence(tx, tenantId, 'SETTLEMENT');
      const settlementRef = this.sequences.formatSettlementRef(seq);

      const settlement = await tx.codSettlement.create({
        data: {
          tenantId,
          settlementRef,
          totalAmountUsd,
          recordCount: records.length,
          settledById: userId,
          notes: dto.notes?.trim() || null,
        },
      });

      await tx.codRecord.updateMany({
        where: { tenantId, id: { in: dto.codRecordIds } },
        data: {
          status: CodStatus.SETTLED,
          settledAt: new Date(),
          settlementId: settlement.id,
        },
      });

      return settlement;
    });

    await this.notificationsService?.recordActivity({
      tenantId,
      actorUserId: userId,
      event: 'COD_SETTLED',
      title: `COD Settlement ${settlement.settlementRef}`,
      message: `Settled ${settlement.recordCount} COD record(s) totaling $${Number(settlement.totalAmountUsd).toFixed(2)} USD.`,
      severity: InAppNotificationSeverity.SUCCESS,
      resourceType: 'CodSettlement',
      resourceId: settlement.id,
      actionUrl: '/app/billing',
    });

    return settlement;
  }

  async listPayments(tenantId: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.paymentTransaction.findMany({
        where: { tenantId },
        include: {
          invoice: { select: { id: true, invoiceNumber: true, totalUsd: true, status: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    );
  }

  async initiatePayment(tenantId: string, dto: InitiatePaymentDto) {
    if (dto.idempotencyKey) {
      const existing = await this.prisma.withTenant(tenantId, (tx) =>
        tx.paymentTransaction.findFirst({
          where: { tenantId, idempotencyKey: dto.idempotencyKey },
        }),
      );
      if (existing) {
        return { transaction: existing, idempotentReplay: true };
      }
    }

    const invoice = await this.prisma.withTenant(tenantId, (tx) =>
      tx.shipmentInvoice.findFirst({
        where: { id: dto.invoiceId, tenantId },
      }),
    );
    if (!invoice) {
      throw new NotFoundException('Invoice not found');
    }
    if (invoice.status === InvoiceStatus.PAID) {
      throw new BadRequestException('Invoice is already paid');
    }

    const transactionId = randomUUID();
    const initiated = await this.paymentAdapter.initiatePayment({
      tenantId,
      transactionId,
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      amountUsd: Number(invoice.totalUsd),
      provider: dto.provider.trim().toUpperCase(),
    });

    const transaction = await this.prisma.withTenant(tenantId, (tx) =>
      tx.paymentTransaction.create({
        data: {
          id: transactionId,
          tenantId,
          invoiceId: invoice.id,
          provider: initiated.provider,
          providerRef: initiated.providerRef,
          amountUsd: invoice.totalUsd,
          status: PaymentTxStatus.PENDING,
          idempotencyKey: dto.idempotencyKey || null,
        },
      }),
    );

    return {
      transaction,
      checkoutUrl: initiated.checkoutUrl,
      idempotentReplay: false,
    };
  }

  async handlePaymentWebhook(
    signatureHeader: string | undefined,
    rawBody: string,
    dto: PaymentWebhookDto,
  ) {
    if (!this.paymentAdapter.verifyWebhookSignature(rawBody, signatureHeader)) {
      throw new UnauthorizedException('Invalid payment webhook signature');
    }

    const txRecord = await this.prisma.paymentTransaction.findUnique({
      where: { id: dto.transactionId },
    });
    if (!txRecord) {
      throw new NotFoundException('Payment transaction not found');
    }

    return this.prisma.withTenant(txRecord.tenantId, async (tx) => {
      const current = await tx.paymentTransaction.findFirst({
        where: { id: txRecord.id, tenantId: txRecord.tenantId },
      });
      if (!current) {
        throw new NotFoundException('Payment transaction not found');
      }

      if (
        current.status === PaymentTxStatus.SUCCEEDED ||
        current.status === PaymentTxStatus.FAILED
      ) {
        return { transaction: current, idempotentReplay: true };
      }

      const nextStatus =
        dto.status === 'SUCCEEDED' ? PaymentTxStatus.SUCCEEDED : PaymentTxStatus.FAILED;

      const updated = await tx.paymentTransaction.update({
        where: { id: current.id },
        data: {
          status: nextStatus,
          providerRef: dto.providerRef,
          idempotencyKey: current.idempotencyKey ?? dto.idempotencyKey,
          webhookPayload: (dto.metadata ?? {
            providerRef: dto.providerRef,
            status: dto.status,
          }) as Prisma.InputJsonValue,
        },
      });

      if (nextStatus === PaymentTxStatus.SUCCEEDED) {
        await tx.shipmentInvoice.update({
          where: { id: current.invoiceId },
          data: {
            status: InvoiceStatus.PAID,
            paidAt: new Date(),
          },
        });
      }

      return { transaction: updated, idempotentReplay: false };
    });
  }

  async handleStripeWebhook(signatureHeader: string | undefined, rawBody: Buffer | string) {
    if (!this.stripeGateway) {
      throw new BadRequestException('StripeGatewayService is not available');
    }

    const event = this.stripeGateway.constructWebhookEvent(rawBody, signatureHeader);

    if (event.type === 'checkout.session.completed') {
      const session = event.data.object as Stripe.Checkout.Session;
      const kind = session.metadata?.kind;

      if (kind === 'SHIPMENT_INVOICE' && session.metadata?.transactionId) {
        return this.markStripeInvoiceTransaction(
          session.metadata.transactionId,
          session.id,
          PaymentTxStatus.SUCCEEDED,
          event.id,
          session as unknown as Record<string, unknown>,
        );
      }

      if (kind === 'SUBSCRIPTION' && session.metadata?.tenantId) {
        return this.activateStripeSubscriptionFromSession(session);
      }
    }

    if (event.type === 'checkout.session.expired') {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.metadata?.kind === 'SHIPMENT_INVOICE' && session.metadata?.transactionId) {
        return this.markStripeInvoiceTransaction(
          session.metadata.transactionId,
          session.id,
          PaymentTxStatus.FAILED,
          event.id,
          session as unknown as Record<string, unknown>,
        );
      }
    }

    if (event.type === 'payment_intent.payment_failed') {
      const intent = event.data.object as Stripe.PaymentIntent;
      if (intent.metadata?.transactionId) {
        return this.markStripeInvoiceTransaction(
          intent.metadata.transactionId,
          intent.id,
          PaymentTxStatus.FAILED,
          event.id,
          intent as unknown as Record<string, unknown>,
        );
      }
    }

    if (
      event.type === 'customer.subscription.updated' ||
      event.type === 'customer.subscription.deleted'
    ) {
      const subscription = event.data.object as Stripe.Subscription;
      const tenantId = subscription.metadata?.tenantId;
      if (tenantId) {
        const mappedStatus =
          event.type === 'customer.subscription.deleted' || subscription.status === 'canceled'
            ? SubscriptionStatus.CANCELLED
            : subscription.status === 'past_due' || subscription.status === 'unpaid'
              ? SubscriptionStatus.PAST_DUE
              : SubscriptionStatus.ACTIVE;

        await this.prisma.tenantSubscription.updateMany({
          where: { tenantId },
          data: { status: mappedStatus },
        });
      }
    }

    return { received: true, eventType: event.type };
  }

  async verifyStripeCheckoutSession(tenantId: string, sessionId: string) {
    if (!this.stripeGateway) {
      throw new BadRequestException('StripeGatewayService is not available');
    }
    const cleanId = sessionId.trim();
    if (!cleanId) {
      throw new BadRequestException('sessionId is required');
    }

    const session = await this.stripeGateway.retrieveCheckoutSession(cleanId);
    if (session.metadata?.tenantId && session.metadata.tenantId !== tenantId) {
      throw new UnauthorizedException('Stripe session does not belong to this tenant');
    }

    const isPaid = session.payment_status === 'paid' || session.status === 'complete';
    if (!isPaid) {
      return {
        verified: false,
        status: session.status,
        paymentStatus: session.payment_status,
      };
    }

    const kind = session.metadata?.kind;
    if (kind === 'SHIPMENT_INVOICE' && session.metadata?.transactionId) {
      const result = await this.markStripeInvoiceTransaction(
        session.metadata.transactionId,
        session.id,
        PaymentTxStatus.SUCCEEDED,
        `verify_${session.id}`,
        session as unknown as Record<string, unknown>,
      );
      return { verified: true, kind, ...result };
    }

    if (kind === 'SUBSCRIPTION') {
      const result = await this.activateStripeSubscriptionFromSession(session);
      return { verified: true, kind, ...result };
    }

    return { verified: true, kind: kind ?? 'UNKNOWN' };
  }

  private async markStripeInvoiceTransaction(
    transactionId: string,
    providerRef: string,
    nextStatus: PaymentTxStatus,
    idempotencyKey: string,
    webhookPayload: Record<string, unknown>,
  ) {
    const txRecord = await this.prisma.paymentTransaction.findUnique({
      where: { id: transactionId },
    });
    if (!txRecord) {
      return { received: true, ignored: true, reason: 'Transaction not found' };
    }

    return this.prisma.withTenant(txRecord.tenantId, async (tx) => {
      const current = await tx.paymentTransaction.findFirst({
        where: { id: txRecord.id, tenantId: txRecord.tenantId },
      });
      if (!current) {
        return { received: true, ignored: true, reason: 'Transaction not found' };
      }

      if (
        current.status === PaymentTxStatus.SUCCEEDED ||
        current.status === PaymentTxStatus.FAILED
      ) {
        return { transaction: current, idempotentReplay: true };
      }

      const updated = await tx.paymentTransaction.update({
        where: { id: current.id },
        data: {
          status: nextStatus,
          providerRef,
          idempotencyKey: current.idempotencyKey ?? idempotencyKey,
          webhookPayload: webhookPayload as Prisma.InputJsonValue,
        },
      });

      if (nextStatus === PaymentTxStatus.SUCCEEDED) {
        await tx.shipmentInvoice.update({
          where: { id: current.invoiceId },
          data: {
            status: InvoiceStatus.PAID,
            paidAt: new Date(),
          },
        });
      }

      return { transaction: updated, idempotentReplay: false };
    });
  }

  private async activateStripeSubscriptionFromSession(session: Stripe.Checkout.Session) {
    const tenantId = session.metadata?.tenantId;
    const planCode = session.metadata?.planCode;
    const billingInterval =
      session.metadata?.billingInterval === 'ANNUAL'
        ? BillingInterval.ANNUAL
        : BillingInterval.MONTHLY;

    if (!tenantId) {
      return { received: true, ignored: true };
    }

    const existingInvoice = await this.prisma.subscriptionInvoice.findFirst({
      where: { stripeSessionId: session.id },
    });
    if (existingInvoice) {
      return { received: true, idempotentReplay: true, invoice: existingInvoice };
    }

    const plan = planCode
      ? await this.prisma.subscriptionPlan.findUnique({ where: { code: planCode } })
      : null;

    const planName = plan?.name ?? session.metadata?.planName ?? 'Growth Enterprise';
    const amountUsd =
      session.amount_total !== null && session.amount_total !== undefined
        ? round2(session.amount_total / 100)
        : Number(
            billingInterval === BillingInterval.ANNUAL
              ? (plan?.annualPriceUsd ?? 0)
              : (plan?.monthlyPriceUsd ?? 0),
          );

    const now = new Date();
    const periodEnd = new Date(now);
    if (billingInterval === BillingInterval.ANNUAL) {
      periodEnd.setFullYear(periodEnd.getFullYear() + 1);
    } else {
      periodEnd.setMonth(periodEnd.getMonth() + 1);
    }

    const stripeCustomerId =
      typeof session.customer === 'string' ? session.customer : session.customer?.id ?? null;
    const stripeSubscriptionId =
      typeof session.subscription === 'string'
        ? session.subscription
        : session.subscription?.id ?? null;

    const invoiceNumber = `SUB-${now.getFullYear()}-${randomUUID().slice(0, 6).toUpperCase()}`;

    await this.prisma.$transaction(async (tx) => {
      await tx.tenantSubscription.upsert({
        where: { tenantId },
        create: {
          tenantId,
          planName,
          status: SubscriptionStatus.ACTIVE,
          billingInterval,
          monthlyShipmentLimit: plan?.monthlyShipmentLimit ?? 100000,
          maxBranches: plan?.maxBranches ?? 15,
          maxUsers: plan?.maxUsers ?? 150,
          startsAt: now,
          endsAt: periodEnd,
          stripeCustomerId,
          stripeSubscriptionId,
        },
        update: {
          planName,
          status: SubscriptionStatus.ACTIVE,
          billingInterval,
          ...(plan
            ? {
                monthlyShipmentLimit: plan.monthlyShipmentLimit,
                maxBranches: plan.maxBranches,
                maxUsers: plan.maxUsers,
              }
            : {}),
          startsAt: now,
          endsAt: periodEnd,
          stripeCustomerId,
          stripeSubscriptionId,
        },
      });

      await tx.subscriptionInvoice.create({
        data: {
          tenantId,
          invoiceNumber,
          planName,
          amountUsd,
          currency: 'USD',
          status: InvoiceStatus.PAID,
          periodStart: now,
          periodEnd,
          stripeSessionId: session.id,
          paidAt: now,
        },
      });

      await tx.subscriptionHistory.create({
        data: {
          tenantId,
          planName,
          action: 'STRIPE_CHECKOUT_COMPLETED',
          status: SubscriptionStatus.ACTIVE,
          notes: `Activated ${planName} (${billingInterval}) via Stripe session ${session.id}`,
        },
      });
    });

    return { received: true, activated: true, tenantId, planName };
  }
}
