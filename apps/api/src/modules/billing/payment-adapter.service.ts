import { Injectable, Optional } from '@nestjs/common';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { StripeGatewayService } from './stripe-gateway.service';

export interface PaymentInitiationResult {
  provider: string;
  providerRef: string;
  checkoutUrl: string;
  status: 'PENDING';
}

@Injectable()
export class PaymentAdapterService {
  constructor(@Optional() private readonly stripeGateway?: StripeGatewayService) {}

  private getWebhookSecret(): string {
    return process.env.PAYMENT_WEBHOOK_SECRET || 'dev-payment-webhook-secret';
  }

  async initiatePayment(params: {
    tenantId?: string;
    transactionId?: string;
    invoiceId: string;
    invoiceNumber: string;
    amountUsd: number;
    provider: string;
  }): Promise<PaymentInitiationResult> {
    const normalizedProvider = params.provider.trim().toUpperCase();

    if (normalizedProvider === 'STRIPE') {
      if (!this.stripeGateway) {
        throw new Error('StripeGatewayService is not available');
      }
      const session = await this.stripeGateway.createInvoiceCheckoutSession({
        tenantId: params.tenantId ?? '',
        invoiceId: params.invoiceId,
        invoiceNumber: params.invoiceNumber,
        transactionId: params.transactionId ?? randomUUID(),
        amountUsd: params.amountUsd,
      });
      return {
        provider: 'STRIPE',
        providerRef: session.sessionId,
        checkoutUrl: session.checkoutUrl,
        status: 'PENDING',
      };
    }

    const providerRef = `PAY-${normalizedProvider.slice(0, 8)}-${randomUUID().slice(0, 8).toUpperCase()}`;
    return {
      provider: params.provider,
      providerRef,
      checkoutUrl: `https://sandbox-payments.example.invalid/checkout/${providerRef}?invoice=${encodeURIComponent(params.invoiceNumber)}`,
      status: 'PENDING',
    };
  }

  signWebhookPayload(payload: string): string {
    return createHmac('sha256', this.getWebhookSecret()).update(payload).digest('hex');
  }

  verifyWebhookSignature(payload: string, signatureHeader: string | undefined): boolean {
    if (!signatureHeader) return false;
    const expected = this.signWebhookPayload(payload);
    const provided = signatureHeader.trim();
    const expectedBuf = Buffer.from(expected, 'utf8');
    const providedBuf = Buffer.from(provided, 'utf8');
    if (expectedBuf.length !== providedBuf.length) {
      return false;
    }
    return timingSafeEqual(expectedBuf, providedBuf);
  }
}
