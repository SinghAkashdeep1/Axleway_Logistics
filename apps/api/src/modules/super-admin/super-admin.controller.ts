import { Body, Controller, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUserProfile } from '@logistics/shared-types';
import { CurrentUser, RequirePlatformAdmin } from '../../common/decorators/auth.decorators';
import { hasPaginationQuery, paginateArray } from '../../common/pagination/pagination.util';
import {
  CreateSubscriptionPlanDto,
  CreateTenantDto,
  OnboardCompanyDto,
  UpdateInquiryStatusDto,
  UpdatePlatformSettingsDto,
  UpdateTenantBrandingDto,
  UpdateTenantDto,
  UpdateTenantStatusDto,
  UpdateTenantSubscriptionDto,
} from './dto/super-admin.dto';
import { SuperAdminService } from './super-admin.service';

@ApiTags('Super Admin')
@ApiCookieAuth()
@RequirePlatformAdmin()
@Controller('super-admin')
export class SuperAdminController {
  constructor(private readonly superAdminService: SuperAdminService) { }

  @Get('dashboard')
  @ApiOperation({ summary: 'Platform-wide Super Admin dashboard metrics and activity' })
  async dashboard() {
    return this.superAdminService.getDashboard();
  }

  @Get('tenants')
  @ApiOperation({ summary: 'List all platform tenants' })
  async listTenants(@Query('page') page?: string, @Query('limit') limit?: string) {
    const items = await this.superAdminService.listTenants();
    return hasPaginationQuery(page, limit) ? paginateArray(items, page, limit) : items;
  }

  @Get('users')
  @ApiOperation({ summary: 'List all tenant users with their respective companies' })
  async listUsers(
    @Query('search') search?: string,
    @Query('tenantId') tenantId?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const items = await this.superAdminService.listUsers({ search, tenantId, status });
    return hasPaginationQuery(page, limit) ? paginateArray(items, page, limit) : items;
  }

  @Get('tenants/check-slug')
  @ApiOperation({ summary: 'Check whether a tenant slug is available' })
  async checkSlug(@Query('slug') slug = '') {
    return this.superAdminService.checkSlugAvailability(slug);
  }

  @Get('tenants/:id')
  @ApiOperation({ summary: 'Get detailed tenant view' })
  async getTenant(@Param('id') id: string) {
    return this.superAdminService.getTenantDetail(id);
  }

  @Post('tenants')
  @ApiOperation({ summary: 'Create a new tenant' })
  async createTenant(@CurrentUser() user: AuthUserProfile, @Body() dto: CreateTenantDto) {
    return this.superAdminService.createTenant(user.id, dto);
  }

  @Patch('tenants/:id')
  @ApiOperation({ summary: 'Edit tenant name or business type' })
  async updateTenant(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Body() dto: UpdateTenantDto,
  ) {
    return this.superAdminService.updateTenant(user.id, id, dto);
  }

  @Patch('tenants/:id/status')
  @ApiOperation({ summary: 'Activate or suspend a tenant' })
  async updateStatus(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Body() dto: UpdateTenantStatusDto,
  ) {
    return this.superAdminService.setTenantStatus(user.id, id, dto.status);
  }

  @Put('tenants/:id/subscription')
  @ApiOperation({ summary: 'Assign subscription and usage limits to a tenant' })
  async updateSubscription(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Body() dto: UpdateTenantSubscriptionDto,
  ) {
    return this.superAdminService.updateSubscription(user.id, id, dto);
  }

  @Put('tenants/:id/branding')
  @ApiOperation({ summary: 'Configure tenant branding' })
  async updateBranding(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Body() dto: UpdateTenantBrandingDto,
  ) {
    return this.superAdminService.updateBranding(user.id, id, dto);
  }

  @Get('tenants/:id/activity')
  @ApiOperation({ summary: 'View tenant platform and audit activity' })
  async tenantActivity(
    @Param('id') id: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const result = await this.superAdminService.getTenantActivity(id);
    return hasPaginationQuery(page, limit)
      ? paginateArray(result.platformEvents, page, limit)
      : result;
  }

  @Post('onboarding')
  @ApiOperation({ summary: 'Execute 10-step company onboarding transaction' })
  async onboard(@CurrentUser() user: AuthUserProfile, @Body() dto: OnboardCompanyDto) {
    return this.superAdminService.onboardCompany(user.id, dto);
  }

  @Get('plans')
  @ApiOperation({ summary: 'List SaaS subscription plans' })
  async listPlans(@Query('page') page?: string, @Query('limit') limit?: string) {
    const items = await this.superAdminService.listPlans();
    return hasPaginationQuery(page, limit) ? paginateArray(items, page, limit) : items;
  }

  @Post('plans')
  @ApiOperation({ summary: 'Create or update a SaaS subscription plan' })
  async createPlan(@Body() dto: CreateSubscriptionPlanDto) {
    return this.superAdminService.createPlan(dto);
  }

  @Get('subscription-revenue')
  @ApiOperation({ summary: 'Get SaaS subscription revenue and invoice summary' })
  async subscriptionRevenue() {
    return this.superAdminService.getSubscriptionRevenue();
  }

  @Get('subscription-invoices')
  @ApiOperation({ summary: 'List paginated SaaS subscription invoices' })
  async subscriptionInvoices(@Query('page') page?: string, @Query('limit') limit?: string) {
    const revenue = await this.superAdminService.getSubscriptionRevenue();
    return paginateArray(revenue.invoices, page, limit);
  }

  @Get('subscription-history')
  @ApiOperation({ summary: 'List paginated SaaS subscription change history' })
  async subscriptionHistory(@Query('page') page?: string, @Query('limit') limit?: string) {
    const revenue = await this.superAdminService.getSubscriptionRevenue();
    return paginateArray(revenue.history, page, limit);
  }

  @Get('inquiries')
  @ApiOperation({ summary: 'List public contact and demo inquiries' })
  async listInquiries(
    @Query('status') status?: string,
    @Query('inquiryType') inquiryType?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const result = await this.superAdminService.listInquiries({ status, inquiryType });
    if (hasPaginationQuery(page, limit)) {
      return paginateArray(result.inquiries, page, limit);
    }
    return result;
  }

  @Patch('inquiries/:id')
  @ApiOperation({ summary: 'Update public inquiry lead status' })
  async updateInquiryStatus(@Param('id') id: string, @Body() dto: UpdateInquiryStatusDto) {
    return this.superAdminService.updateInquiryStatus(id, dto.status);
  }

  @Get('settings')
  @ApiOperation({ summary: 'Get global SaaS platform settings' })
  async getSettings() {
    return this.superAdminService.getPlatformSettings();
  }

  @Put('settings')
  @ApiOperation({ summary: 'Update global SaaS platform settings' })
  async updateSettings(
@CurrentUser() user: AuthUserProfile,
  @Body() dto: UpdatePlatformSettingsDto,
  ) {
  return this.superAdminService.updatePlatformSettings(user.id, dto);
}
}
