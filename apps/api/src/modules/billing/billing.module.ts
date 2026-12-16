import { Module } from '@nestjs/common';
import { PricingModule } from '../pricing/pricing.module';
import { BillingController } from './billing.controller';
import { BillingService } from './billing.service';
import { PaymentAdapterService } from './payment-adapter.service';
import { StripeGatewayService } from './stripe-gateway.service';

@Module({
  imports: [PricingModule],
  controllers: [BillingController],
  providers: [BillingService, PaymentAdapterService, StripeGatewayService],
  exports: [BillingService, PaymentAdapterService, StripeGatewayService],
})
export class BillingModule {}
