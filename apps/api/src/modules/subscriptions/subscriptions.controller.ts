import { Body, Controller, Get, Param, Post, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { FastifyReply } from 'fastify';
import type { AuthUserProfile } from '@logistics/shared-types';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { CreateSubscriptionCheckoutDto } from './dto/subscriptions.dto';
import { SubscriptionsService } from './subscriptions.service';

@ApiTags('Subscriptions')
@ApiBearerAuth()
@Controller('subscriptions')
export class SubscriptionsController {
  constructor(private readonly subscriptionsService: SubscriptionsService) {}

  @Get('plans')
  @RequirePermissions('billing:view')
  @ApiOperation({ summary: 'List active SaaS subscription plans' })
  listPlans() {
    return this.subscriptionsService.listActivePlans();
  }

  @Get('current')
  @RequirePermissions('billing:view')
  @ApiOperation({ summary: 'Get current tenant subscription, invoices, and Stripe status' })
  getCurrent(@CurrentUser() user: AuthUserProfile) {
    return this.subscriptionsService.getCurrentSubscription(user.tenantId);
  }

  @Post('checkout')
  @RequirePermissions('billing:create')
  @ApiOperation({ summary: 'Create a Stripe Checkout session to subscribe or upgrade plan' })
  createCheckout(
    @CurrentUser() user: AuthUserProfile,
    @Body() dto: CreateSubscriptionCheckoutDto,
  ) {
    return this.subscriptionsService.createCheckoutSession(user.tenantId, user.email, dto);
  }

  @Post('portal')
  @RequirePermissions('billing:create')
  @ApiOperation({ summary: 'Create a Stripe Customer Billing Portal session' })
  createPortal(@CurrentUser() user: AuthUserProfile) {
    return this.subscriptionsService.createPortalSession(user.tenantId);
  }

  @Get('invoices/:id/pdf')
  @RequirePermissions('billing:view')
  @ApiOperation({ summary: 'Download themed SaaS subscription invoice PDF' })
  async downloadInvoicePdf(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Res() reply: FastifyReply,
  ) {
    const buffer = await this.subscriptionsService.generateSubscriptionInvoicePdf(
      user.tenantId,
      id,
    );
    reply
      .header('Content-Type', 'application/pdf')
      .header('Content-Disposition', `inline; filename="subscription-invoice-${id}.pdf"`)
      .send(buffer);
  }
}

