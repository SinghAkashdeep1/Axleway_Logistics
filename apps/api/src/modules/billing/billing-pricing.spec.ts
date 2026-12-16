import { BadRequestException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import {
  ChargeType,
  CodStatus,
  InvoiceStatus,
  PaymentTxStatus,
  ServiceLevel,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { SequenceService } from '../../database/sequence.service';
import { PricingService } from '../pricing/pricing.service';
import { BillingService } from './billing.service';
import { PaymentAdapterService } from './payment-adapter.service';
import { StripeGatewayService } from './stripe-gateway.service';

describe('Phase 8: Pricing, Invoicing, COD & Payment Webhooks', () => {
  const tenantA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

  function createMockPrisma(txOverrides: Record<string, unknown>) {
    return {
      withTenant: jest.fn(async (_tenantId: string, fn: (tx: unknown) => Promise<unknown>) =>
        fn(txOverrides),
      ),
      paymentTransaction: txOverrides.paymentTransaction,
    } as unknown as PrismaService;
  }

  describe('PricingService', () => {
    it('calculates deterministic USD breakdown with volumetric weight, zone specificity, charges, and tax', async () => {
      const tx = {
        pricingRateCard: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: 'rc-generic',
              code: 'RC-STD',
              name: 'Generic Standard',
              version: 1,
              serviceType: ServiceLevel.STANDARD,
              originZoneCode: null,
              destinationZoneCode: null,
              baseRateUsd: 8,
              perLbRateUsd: 1.5,
              minWeightLbs: 1,
              taxRatePercent: 8.25,
            },
            {
              id: 'rc-lane',
              code: 'RC-NYC-CHI',
              name: 'NYC to Chicago Standard',
              version: 2,
              serviceType: ServiceLevel.STANDARD,
              originZoneCode: 'ZONE-NYC',
              destinationZoneCode: 'ZONE-CHI',
              baseRateUsd: 10,
              perLbRateUsd: 2,
              minWeightLbs: 1,
              taxRatePercent: 8.25,
            },
          ]),
        },
        pricingAdditionalCharge: {
          findMany: jest.fn().mockResolvedValue([
            {
              code: 'CHG-HANDLING',
              name: 'Handling Fee',
              chargeType: ChargeType.FIXED,
              amountUsd: 5,
            },
            {
              code: 'CHG-INSURANCE',
              name: 'Transit Insurance (5%)',
              chargeType: ChargeType.PERCENT_OF_FREIGHT,
              amountUsd: 5,
            },
          ]),
        },
      };

      const pricing = new PricingService(createMockPrisma(tx));
      // Volumetric: (13.9 * 10 * 10) / 139 = 10 lbs > actual 4 lbs
      const result = await pricing.calculateCharge(tenantA, {
        serviceType: ServiceLevel.STANDARD,
        weightLbs: 4,
        lengthIn: 13.9,
        widthIn: 10,
        heightIn: 10,
        originZoneCode: 'ZONE-NYC',
        destinationZoneCode: 'ZONE-CHI',
        additionalChargeCodes: ['CHG-HANDLING', 'CHG-INSURANCE'],
      });

      expect(result.rateCard.code).toBe('RC-NYC-CHI');
      expect(result.rateCard.version).toBe(2);
      expect(result.volumetricWeightLbs).toBe(10);
      expect(result.billableWeightLbs).toBe(10);
      // freight = 10 + 10 * 2 = 30
      expect(result.freightUsd).toBe(30);
      // additional = 5 + 5% of 30 (1.5) = 6.5
      expect(result.additionalTotalUsd).toBe(6.5);
      // subtotal = 36.5, tax 8.25% = 3.01, total = 39.51
      expect(result.subtotalUsd).toBe(36.5);
      expect(result.taxUsd).toBe(3.01);
      expect(result.totalUsd).toBe(39.51);
    });
  });

  describe('BillingService', () => {
    it('generates a tenant-scoped invoice in USD using SequenceService', async () => {
      const createdInvoice = {
        id: 'inv-1',
        tenantId: tenantA,
        invoiceNumber: 'INV-2026-000007',
        currency: 'USD',
        subtotalUsd: 100,
        taxUsd: 8.25,
        totalUsd: 108.25,
        status: InvoiceStatus.ISSUED,
      };
      const tx = {
        shipment: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'shp-1',
            tenantId: tenantA,
            customerId: 'cust-1',
            serviceLevel: ServiceLevel.STANDARD,
            weightLbs: 2,
          }),
        },
        shipmentInvoice: {
          create: jest.fn().mockResolvedValue(createdInvoice),
        },
      };
      const sequences = {
        nextSequence: jest.fn().mockResolvedValue(7),
        formatInvoiceNumber: jest.fn().mockReturnValue('INV-2026-000007'),
      } as unknown as SequenceService;

      const billing = new BillingService(
        createMockPrisma(tx),
        sequences,
        {} as PricingService,
        new PaymentAdapterService(),
      );

      const inv = await billing.createInvoice(tenantA, {
        shipmentId: 'shp-1',
        subtotalUsd: 100,
        taxRatePercent: 8.25,
      });

      expect(inv.invoiceNumber).toBe('INV-2026-000007');
      expect(tx.shipmentInvoice.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            tenantId: tenantA,
            subtotalUsd: 100,
            taxUsd: 8.25,
            totalUsd: 108.25,
          }),
        }),
      );
    });

    it('enforces COD collection & batch settlement reconciliation', async () => {
      const tx = {
        shipment: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'shp-prepaid',
            tenantId: tenantA,
            paymentType: 'PREPAID',
          }),
        },
        codRecord: {
          findMany: jest.fn().mockResolvedValue([
            { id: 'cod-1', status: CodStatus.COLLECTED, collectedAmountUsd: 120 },
            { id: 'cod-2', status: CodStatus.COLLECTED, collectedAmountUsd: 85 },
          ]),
          updateMany: jest.fn().mockResolvedValue({ count: 2 }),
        },
        codSettlement: {
          create: jest.fn().mockResolvedValue({
            id: 'stl-1',
            settlementRef: 'STL-2026-000001',
            totalAmountUsd: 205,
            recordCount: 2,
          }),
        },
      };
      const sequences = {
        nextSequence: jest.fn().mockResolvedValue(1),
        formatSettlementRef: jest.fn().mockReturnValue('STL-2026-000001'),
      } as unknown as SequenceService;

      const billing = new BillingService(
        createMockPrisma(tx),
        sequences,
        {} as PricingService,
        new PaymentAdapterService(),
      );

      await expect(
        billing.collectCod(tenantA, { shipmentId: 'shp-prepaid', collectedAmountUsd: 50 }),
      ).rejects.toThrow(BadRequestException);

      const settlement = await billing.settleCod(tenantA, 'user-1', {
        codRecordIds: ['cod-1', 'cod-2'],
        notes: 'End-of-day remittance',
      });
      expect(settlement.settlementRef).toBe('STL-2026-000001');
      expect(settlement.totalAmountUsd).toBe(205);
    });

    it('verifies HMAC webhook signatures and processes payment callbacks idempotently', async () => {
      const adapter = new PaymentAdapterService();
      const txRow = {
        id: 'tx-1',
        tenantId: tenantA,
        invoiceId: 'inv-1',
        provider: 'STRIPE_DEMO',
        status: PaymentTxStatus.PENDING,
        idempotencyKey: null,
      };
      const tx = {
        paymentTransaction: {
          findUnique: jest.fn().mockResolvedValue(txRow),
          findFirst: jest.fn().mockResolvedValue(txRow),
          update: jest.fn().mockResolvedValue({
            ...txRow,
            status: PaymentTxStatus.SUCCEEDED,
          }),
        },
        shipmentInvoice: {
          update: jest.fn().mockResolvedValue({ id: 'inv-1', status: InvoiceStatus.PAID }),
        },
      };

      const billing = new BillingService(
        createMockPrisma(tx),
        {} as SequenceService,
        {} as PricingService,
        adapter,
      );

      const payload = {
        transactionId: 'tx-1',
        providerRef: 'PAY-1234',
        status: 'SUCCEEDED' as const,
        idempotencyKey: 'idem-1',
      };
      const rawBody = JSON.stringify(payload);

      await expect(billing.handlePaymentWebhook('invalid-sig', rawBody, payload)).rejects.toThrow(
        UnauthorizedException,
      );

      const validSig = adapter.signWebhookPayload(rawBody);
      const res = await billing.handlePaymentWebhook(validSig, rawBody, payload);
      expect(res.idempotentReplay).toBe(false);
      expect(res.transaction.status).toBe(PaymentTxStatus.SUCCEEDED);
      expect(tx.shipmentInvoice.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'inv-1' },
          data: expect.objectContaining({ status: InvoiceStatus.PAID }),
        }),
      );

      // Replay with already SUCCEEDED transaction
      tx.paymentTransaction.findFirst.mockResolvedValueOnce({
        ...txRow,
        status: PaymentTxStatus.SUCCEEDED,
      });
      const replay = await billing.handlePaymentWebhook(validSig, rawBody, payload);
      expect(replay.idempotentReplay).toBe(true);
    });

    it('blocks cross-tenant invoice access', async () => {
      const tx = {
        shipmentInvoice: {
          findFirst: jest.fn().mockResolvedValue(null),
        },
      };
      const billing = new BillingService(
        createMockPrisma(tx),
        {} as SequenceService,
        {} as PricingService,
        new PaymentAdapterService(),
      );

      await expect(billing.generateInvoicePdf('tenant-b', 'inv-from-a')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('processes Stripe checkout.session.completed webhooks for invoices and subscriptions', async () => {
      const txRow = {
        id: 'tx-stripe-1',
        tenantId: tenantA,
        invoiceId: 'inv-stripe-1',
        provider: 'STRIPE',
        status: PaymentTxStatus.PENDING,
        idempotencyKey: null,
      };
      const tx = {
        paymentTransaction: {
          findUnique: jest.fn().mockResolvedValue(txRow),
          findFirst: jest.fn().mockResolvedValue(txRow),
          update: jest.fn().mockResolvedValue({ ...txRow, status: PaymentTxStatus.SUCCEEDED }),
        },
        shipmentInvoice: {
          update: jest.fn().mockResolvedValue({ id: 'inv-stripe-1', status: InvoiceStatus.PAID }),
        },
        subscriptionInvoice: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({ id: 'sub-inv-1' }),
        },
        subscriptionPlan: {
          findUnique: jest.fn().mockResolvedValue({
            code: 'GROWTH',
            name: 'Growth Enterprise',
            monthlyPriceUsd: 399,
            annualPriceUsd: 339,
            monthlyShipmentLimit: 100000,
            maxBranches: 15,
            maxUsers: 150,
          }),
        },
        tenantSubscription: {
          upsert: jest.fn().mockResolvedValue({ tenantId: tenantA, status: 'ACTIVE' }),
        },
        subscriptionHistory: {
          create: jest.fn().mockResolvedValue({ id: 'hist-1' }),
        },
      };

      const mockPrisma = {
        ...createMockPrisma(tx),
        paymentTransaction: tx.paymentTransaction,
        subscriptionInvoice: tx.subscriptionInvoice,
        subscriptionPlan: tx.subscriptionPlan,
        $transaction: async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx),
      } as unknown as PrismaService;

      const mockStripeGateway = {
        isConfigured: () => true,
        constructWebhookEvent: jest
          .fn()
          .mockReturnValueOnce({
            id: 'evt_inv_1',
            type: 'checkout.session.completed',
            data: {
              object: {
                id: 'cs_test_inv',
                metadata: { kind: 'SHIPMENT_INVOICE', transactionId: 'tx-stripe-1' },
              },
            },
          })
          .mockReturnValueOnce({
            id: 'evt_sub_1',
            type: 'checkout.session.completed',
            data: {
              object: {
                id: 'cs_test_sub',
                amount_total: 39900,
                customer: 'cus_test_123',
                subscription: 'sub_test_123',
                metadata: {
                  kind: 'SUBSCRIPTION',
                  tenantId: tenantA,
                  planCode: 'GROWTH',
                  planName: 'Growth Enterprise',
                  billingInterval: 'MONTHLY',
                },
              },
            },
          }),
      } as unknown as StripeGatewayService;

      const billing = new BillingService(
        mockPrisma,
        {} as SequenceService,
        {} as PricingService,
        new PaymentAdapterService(mockStripeGateway),
        mockStripeGateway,
      );

      const invRes = await billing.handleStripeWebhook('t=1,v1=sig', '{}');
      expect((invRes as { transaction: { status: string } }).transaction.status).toBe(
        PaymentTxStatus.SUCCEEDED,
      );
      expect(tx.shipmentInvoice.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'inv-stripe-1' },
          data: expect.objectContaining({ status: InvoiceStatus.PAID }),
        }),
      );

      const subRes = await billing.handleStripeWebhook('t=1,v1=sig', '{}');
      expect((subRes as { activated: boolean; planName: string }).activated).toBe(true);
      expect(tx.tenantSubscription.upsert).toHaveBeenCalled();
      expect(tx.subscriptionInvoice.create).toHaveBeenCalled();
      expect(tx.subscriptionHistory.create).toHaveBeenCalled();
    });
  });
});
