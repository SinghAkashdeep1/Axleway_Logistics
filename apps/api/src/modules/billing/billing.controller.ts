import { Body, Controller, Get, Headers, Param, Post, Query, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { CurrentUser, Public, RequirePermissions } from '../../common/decorators/auth.decorators';
import { hasPaginationQuery, paginateArray } from '../../common/pagination/pagination.util';
import type { AuthUserProfile } from '@logistics/shared-types';
import { BillingService } from './billing.service';
import {
  CreateInvoiceDto,
  InitiatePaymentDto,
  PaymentWebhookDto,
  RecordCodCollectionDto,
  SettleCodDto,
  VerifyStripeSessionDto,
} from './dto/billing.dto';

@ApiTags('Billing & Finance')
@ApiBearerAuth()
@Controller('billing')
export class BillingController {
  constructor(private readonly billingService: BillingService) { }

  @Get('summary')
  @RequirePermissions('billing:view')
  @ApiOperation({ summary: 'Get financial reporting summary in USD' })
  getSummary(@CurrentUser() user: AuthUserProfile) {
    return this.billingService.getFinancialSummary(user.tenantId);
  }

  @Get('invoices')
  @RequirePermissions('billing:view')
  @ApiOperation({ summary: 'List shipment invoices' })
  async listInvoices(
    @CurrentUser() user: AuthUserProfile,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const items = await this.billingService.listInvoices(user.tenantId);
    return hasPaginationQuery(page, limit) ? paginateArray(items, page, limit) : items;
  }

  @Post('invoices')
  @RequirePermissions('billing:create')
  @ApiOperation({ summary: 'Generate a shipment invoice in USD' })
  createInvoice(@CurrentUser() user: AuthUserProfile, @Body() dto: CreateInvoiceDto) {
    return this.billingService.createInvoice(user.tenantId, dto);
  }

  @Get('invoices/:id/pdf')
  @RequirePermissions('billing:view')
  @ApiOperation({ summary: 'Download shipment invoice PDF' })
  async downloadInvoicePdf(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Res() reply: FastifyReply,
  ) {
    const buffer = await this.billingService.generateInvoicePdf(user.tenantId, id);
    reply
      .header('Content-Type', 'application/pdf')
      .header('Content-Disposition', `inline; filename="invoice-${id}.pdf"`)
      .send(buffer);
  }

  @Get('cod')
  @RequirePermissions('billing:view')
  @ApiOperation({ summary: 'List COD records and settlements' })
  async listCod(
    @CurrentUser() user: AuthUserProfile,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const result = await this.billingService.listCodRecords(user.tenantId);
    if (hasPaginationQuery(page, limit)) {
      return paginateArray(result.records, page, limit);
    }
    return result;
  }

  @Post('cod/collect')
  @RequirePermissions('billing:update')
  @ApiOperation({ summary: 'Record COD collection for a shipment' })
  collectCod(@CurrentUser() user: AuthUserProfile, @Body() dto: RecordCodCollectionDto) {
    return this.billingService.collectCod(user.tenantId, dto);
  }

  @Post('cod/settle')
  @RequirePermissions('billing:approve')
  @ApiOperation({ summary: 'Settle collected COD records in a batch' })
  settleCod(@CurrentUser() user: AuthUserProfile, @Body() dto: SettleCodDto) {
    return this.billingService.settleCod(user.tenantId, user.id, dto);
  }

  @Get('payments')
  @RequirePermissions('billing:view')
  @ApiOperation({ summary: 'List payment transactions' })
  async listPayments(
    @CurrentUser() user: AuthUserProfile,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const items = await this.billingService.listPayments(user.tenantId);
    return hasPaginationQuery(page, limit) ? paginateArray(items, page, limit) : items;
  }

  @Get('gateway-status')
  @RequirePermissions('billing:view')
  @ApiOperation({ summary: 'Check whether Stripe payment gateway is configured' })
  gatewayStatus() {
    return this.billingService.getGatewayStatus();
  }

  @Post('payments/initiate')
  @RequirePermissions('billing:create')
  @ApiOperation({ summary: 'Initiate payment through adapter (remains PENDING until webhook)' })
  initiatePayment(@CurrentUser() user: AuthUserProfile, @Body() dto: InitiatePaymentDto) {
    return this.billingService.initiatePayment(user.tenantId, dto);
  }

  @Post('stripe/verify-session')
  @RequirePermissions('billing:create')
  @ApiOperation({ summary: 'Verify completed Stripe Checkout session on redirect' })
  verifyStripeSession(
    @CurrentUser() user: AuthUserProfile,
    @Body() dto: VerifyStripeSessionDto,
  ) {
    return this.billingService.verifyStripeCheckoutSession(user.tenantId, dto.sessionId);
  }

  @Public()
  @Post('webhooks/payment')
  @ApiOperation({ summary: 'Verify HMAC signature and process idempotent payment webhook' })
  handleWebhook(
    @Headers('x-webhook-signature') signature: string | undefined,
    @Req() req: FastifyRequest,
    @Body() dto: PaymentWebhookDto,
  ) {
    const raw = (req as FastifyRequest & { rawBody?: Buffer | string }).rawBody;
    const rawBody =
      typeof raw === 'string'
        ? raw
        : Buffer.isBuffer(raw)
          ? raw.toString('utf8')
          : JSON.stringify(dto);
    return this.billingService.handlePaymentWebhook(signature, rawBody, dto);
  }

  @Public()
  @Post('webhooks/stripe')
  @ApiOperation({ summary: 'Verify Stripe signature and process checkout/subscription webhooks' })
  handleStripeWebhook(
    @Headers('stripe-signature') signature: string | undefined,
    @Req() req: FastifyRequest,
  ) {
    const raw = (req as FastifyRequest & { rawBody?: Buffer | string }).rawBody;
    const rawBody = raw ?? JSON.stringify(req.body ?? {});
    return this.billingService.handleStripeWebhook(signature, rawBody);
  }
}
