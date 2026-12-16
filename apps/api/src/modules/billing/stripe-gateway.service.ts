import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import Stripe from 'stripe';

export interface CreateInvoiceCheckoutParams {
  tenantId: string;
  invoiceId: string;
  invoiceNumber: string;
  transactionId: string;
  amountUsd: number;
  successUrl?: string;
  cancelUrl?: string;
}

export interface CreateSubscriptionCheckoutParams {
  tenantId: string;
  planCode: string;
  planName: string;
  billingInterval: 'MONTHLY' | 'ANNUAL';
  amountUsd: number;
  stripePriceId?: string | null;
  stripeCustomerId?: string | null;
  customerEmail?: string | null;
  successUrl?: string;
  cancelUrl?: string;
}

@Injectable()
export class StripeGatewayService {
  private client: Stripe | null = null;

  private getSecretKey(): string | undefined {
    const key = process.env.STRIPE_SECRET_KEY?.trim();
    return key ? key : undefined;
  }

  private getWebhookSecret(): string | undefined {
    const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
    return secret ? secret : undefined;
  }

  private getFrontendBaseUrl(): string {
    return (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, '');
  }

  isConfigured(): boolean {
    return Boolean(this.getSecretKey());
  }

  private getClient(): Stripe {
    const secretKey = this.getSecretKey();
    if (!secretKey) {
      throw new BadRequestException(
        'Stripe is not configured. Set STRIPE_SECRET_KEY in environment variables.',
      );
    }
    if (!this.client) {
      this.client = new Stripe(secretKey);
    }
    return this.client;
  }

  async createInvoiceCheckoutSession(
    params: CreateInvoiceCheckoutParams,
  ): Promise<{ sessionId: string; checkoutUrl: string }> {
    const stripe = this.getClient();
    const baseUrl = this.getFrontendBaseUrl();
    const successUrl =
      params.successUrl ||
      process.env.STRIPE_SUCCESS_URL?.trim() ||
      `${baseUrl}/app/billing?payment=success&session_id={CHECKOUT_SESSION_ID}`;
    const cancelUrl =
      params.cancelUrl ||
      process.env.STRIPE_CANCEL_URL?.trim() ||
      `${baseUrl}/app/billing?payment=cancelled`;

    const amountCents = Math.round(params.amountUsd * 100);
    if (amountCents < 50) {
      throw new BadRequestException('Minimum Stripe charge amount is $0.50 USD');
    }

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      client_reference_id: params.transactionId,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: 'usd',
            unit_amount: amountCents,
            product_data: {
              name: `Shipment Invoice ${params.invoiceNumber}`,
              description: `Logistics invoice payment (${params.invoiceNumber})`,
            },
          },
        },
      ],
      metadata: {
        kind: 'SHIPMENT_INVOICE',
        tenantId: params.tenantId,
        invoiceId: params.invoiceId,
        invoiceNumber: params.invoiceNumber,
        transactionId: params.transactionId,
      },
      success_url: successUrl,
      cancel_url: cancelUrl,
    });

    if (!session.url) {
      throw new BadRequestException('Stripe did not return a checkout URL');
    }

    return {
      sessionId: session.id,
      checkoutUrl: session.url,
    };
  }

  async createSubscriptionCheckoutSession(
    params: CreateSubscriptionCheckoutParams,
  ): Promise<{ sessionId: string; checkoutUrl: string }> {
    const stripe = this.getClient();
    const baseUrl = this.getFrontendBaseUrl();
    const successUrl =
      params.successUrl || `${baseUrl}/app/billing?tab=subscription&subscription=success&session_id={CHECKOUT_SESSION_ID}`;
    const cancelUrl =
      params.cancelUrl || `${baseUrl}/app/billing?tab=subscription&subscription=cancelled`;

    const amountCents = Math.round(params.amountUsd * 100);
    if (!params.stripePriceId && amountCents < 50) {
      throw new BadRequestException('Minimum Stripe subscription amount is $0.50 USD');
    }

    const metadata = {
      kind: 'SUBSCRIPTION',
      tenantId: params.tenantId,
      planCode: params.planCode,
      planName: params.planName,
      billingInterval: params.billingInterval,
    };

    const lineItem: Stripe.Checkout.SessionCreateParams.LineItem = params.stripePriceId
      ? { price: params.stripePriceId, quantity: 1 }
      : {
          quantity: 1,
          price_data: {
            currency: 'usd',
            unit_amount: amountCents,
            recurring: {
              interval: params.billingInterval === 'ANNUAL' ? 'year' : 'month',
            },
            product_data: {
              name: `${params.planName} Plan`,
              description: `${params.billingInterval === 'ANNUAL' ? 'Annual' : 'Monthly'} SaaS subscription`,
            },
          },
        };

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      client_reference_id: params.tenantId,
      ...(params.stripeCustomerId
        ? { customer: params.stripeCustomerId }
        : params.customerEmail
          ? { customer_email: params.customerEmail }
          : {}),
      line_items: [lineItem],
      metadata,
      subscription_data: {
        metadata,
      },
      success_url: successUrl,
      cancel_url: cancelUrl,
    });

    if (!session.url) {
      throw new BadRequestException('Stripe did not return a subscription checkout URL');
    }

    return {
      sessionId: session.id,
      checkoutUrl: session.url,
    };
  }

  async createBillingPortalSession(params: {
    stripeCustomerId: string;
    returnUrl?: string;
  }): Promise<{ url: string }> {
    const stripe = this.getClient();
    const returnUrl = params.returnUrl || `${this.getFrontendBaseUrl()}/app/billing?tab=subscription`;
    const session = await stripe.billingPortal.sessions.create({
      customer: params.stripeCustomerId,
      return_url: returnUrl,
    });
    return { url: session.url };
  }

  async retrieveCheckoutSession(sessionId: string): Promise<Stripe.Checkout.Session> {
    const stripe = this.getClient();
    return stripe.checkout.sessions.retrieve(sessionId);
  }

  constructWebhookEvent(rawBody: Buffer | string, signatureHeader: string | undefined): Stripe.Event {
    const webhookSecret = this.getWebhookSecret();
    if (!webhookSecret) {
      throw new UnauthorizedException('STRIPE_WEBHOOK_SECRET is not configured');
    }
    if (!signatureHeader) {
      throw new UnauthorizedException('Missing stripe-signature header');
    }
    const stripe = this.getClient();
    try {
      return stripe.webhooks.constructEvent(rawBody, signatureHeader, webhookSecret);
    } catch (err) {
      throw new UnauthorizedException(
        err instanceof Error ? `Invalid Stripe webhook signature: ${err.message}` : 'Invalid Stripe webhook signature',
      );
    }
  }
}
