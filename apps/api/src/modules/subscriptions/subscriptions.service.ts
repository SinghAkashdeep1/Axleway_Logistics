import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { renderThemedInvoicePdf } from '../billing/invoice-pdf.util';
import { StripeGatewayService } from '../billing/stripe-gateway.service';
import { CreateSubscriptionCheckoutDto } from './dto/subscriptions.dto';

@Injectable()
export class SubscriptionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stripeGateway: StripeGatewayService,
    @Optional() private readonly redis?: RedisService,
  ) {}

  private async getPlatformName(): Promise<string> {
    try {
      if (this.redis) {
        const client = this.redis.getClient();
        if (client.status === 'wait') await client.connect();
        const raw = await client.get('platform:settings:v1');
        if (raw) {
          const parsed = JSON.parse(raw) as { platformName?: string };
          if (parsed.platformName?.trim()) return parsed.platformName.trim();
        }
      }
    } catch {
      // Fallback to default platform name
    }
    return 'Axleway Logistics SaaS';
  }

  async listActivePlans() {
    return this.prisma.subscriptionPlan.findMany({
      where: { isActive: true },
      orderBy: { monthlyPriceUsd: 'asc' },
    });
  }

  async getCurrentSubscription(tenantId: string) {
    const [subscription, invoices, history] = await Promise.all([
      this.prisma.tenantSubscription.findUnique({ where: { tenantId } }),
      this.prisma.subscriptionInvoice.findMany({
        where: { tenantId },
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
      this.prisma.subscriptionHistory.findMany({
        where: { tenantId },
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
    ]);

    return {
      subscription,
      invoices,
      history,
      stripeConfigured: this.stripeGateway.isConfigured(),
    };
  }

  async createCheckoutSession(
    tenantId: string,
    customerEmail: string | undefined,
    dto: CreateSubscriptionCheckoutDto,
  ) {
    const plan = await this.prisma.subscriptionPlan.findUnique({
      where: { code: dto.planCode.trim().toUpperCase() },
    });
    if (!plan || !plan.isActive) {
      throw new NotFoundException('Subscription plan not found or inactive');
    }

    const amountUsd =
      dto.billingInterval === 'ANNUAL'
        ? Number(plan.annualPriceUsd)
        : Number(plan.monthlyPriceUsd);

    if (amountUsd <= 0) {
      throw new BadRequestException(
        'This plan requires custom enterprise pricing. Please contact sales.',
      );
    }

    const stripePriceId =
      dto.billingInterval === 'ANNUAL' ? plan.stripeAnnualPriceId : plan.stripeMonthlyPriceId;

    const existingSub = await this.prisma.tenantSubscription.findUnique({
      where: { tenantId },
      select: { stripeCustomerId: true },
    });

    const session = await this.stripeGateway.createSubscriptionCheckoutSession({
      tenantId,
      planCode: plan.code,
      planName: plan.name,
      billingInterval: dto.billingInterval,
      amountUsd,
      stripePriceId,
      stripeCustomerId: existingSub?.stripeCustomerId ?? null,
      customerEmail: customerEmail ?? null,
    });

    return {
      checkoutUrl: session.checkoutUrl,
      sessionId: session.sessionId,
      planCode: plan.code,
      billingInterval: dto.billingInterval,
    };
  }

  async createPortalSession(tenantId: string) {
    const sub = await this.prisma.tenantSubscription.findUnique({
      where: { tenantId },
      select: { stripeCustomerId: true },
    });
    if (!sub?.stripeCustomerId) {
      throw new BadRequestException(
        'No Stripe customer is linked to this workspace yet. Subscribe to a plan via Stripe Checkout first.',
      );
    }
    return this.stripeGateway.createBillingPortalSession({
      stripeCustomerId: sub.stripeCustomerId,
    });
  }

  async generateSubscriptionInvoicePdf(tenantId: string, invoiceId: string): Promise<Buffer> {
    const [invoice, platformName] = await Promise.all([
      this.prisma.subscriptionInvoice.findFirst({
        where: { id: invoiceId, tenantId },
        include: {
          tenant: {
            select: {
              name: true,
              slug: true,
              branding: { select: { displayName: true } },
            },
          },
        },
      }),
      this.getPlatformName(),
    ]);
    if (!invoice) {
      throw new NotFoundException('Subscription invoice not found');
    }

    const amount = Number(invoice.amountUsd);
    const periodText = `${invoice.periodStart.toISOString().slice(0, 10)} to ${invoice.periodEnd.toISOString().slice(0, 10)}`;
    const orgName = invoice.tenant.branding?.displayName || invoice.tenant.name;

    return renderThemedInvoicePdf({
      issuerName: platformName,
      subtitle: 'SAAS SUBSCRIPTION INVOICE',
      invoiceNumber: invoice.invoiceNumber,
      status: invoice.status,
      issuedDate: invoice.createdAt.toISOString().slice(0, 10),
      periodText,
      billedToTitle: 'Subscriber Organization',
      billedToLines: [orgName, `Workspace: ${invoice.tenant.slug}`],
      lineItems: [
        {
          description: `${invoice.planName} Subscription (${periodText})`,
          qty: '1',
          unitPriceUsd: amount,
          totalUsd: amount,
        },
      ],
      subtotalUsd: amount,
      taxUsd: 0,
      totalUsd: amount,
      footerNote: `${platformName} · Subscription Receipt · All amounts in USD`,
    });
  }
}

