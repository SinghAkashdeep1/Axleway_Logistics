import { Body, Controller, Get, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUserProfile } from '@logistics/shared-types';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { hasPaginationQuery, paginateArray } from '../../common/pagination/pagination.util';
import { UpdateTenantBrandingDto } from '../super-admin/dto/super-admin.dto';
import { CompanyService } from './company.service';
import {
  CreateWarehouseDto,
  UpdateCompanyProfileDto,
  UpdateCompanySettingsDto,
} from './dto/company.dto';

@ApiTags('Company Administration')
@ApiCookieAuth()
@Controller('company')
export class CompanyController {
  constructor(private readonly companyService: CompanyService) { }

  @Get('dashboard')
  @ApiOperation({ summary: 'Aggregated company operational dashboard (role-scoped)' })
  async dashboard(@CurrentUser() user: AuthUserProfile) {
    return this.companyService.getDashboard(user.tenantId, user.permissions);
  }

  @Get('profile')
  @RequirePermissions('tenants:view')
  @ApiOperation({ summary: 'Get primary company profile' })
  async profile(@CurrentUser() user: AuthUserProfile) {
    return this.companyService.getProfile(user.tenantId);
  }

  @Patch('profile')
  @RequirePermissions('tenants:update')
  @ApiOperation({ summary: 'Update primary company profile' })
  async updateProfile(@CurrentUser() user: AuthUserProfile, @Body() dto: UpdateCompanyProfileDto) {
    return this.companyService.updateProfile(user.tenantId, user.id, dto);
  }

  @Get('branding')
  @RequirePermissions('tenants:view')
  @ApiOperation({ summary: 'Get tenant branding configuration' })
  async branding(@CurrentUser() user: AuthUserProfile) {
    return this.companyService.getBranding(user.tenantId);
  }

  @Put('branding')
  @RequirePermissions('settings:manage_settings')
  @ApiOperation({ summary: 'Update tenant branding configuration' })
  async updateBranding(@CurrentUser() user: AuthUserProfile, @Body() dto: UpdateTenantBrandingDto) {
    return this.companyService.updateBranding(user.tenantId, user.id, dto);
  }

  @Get('settings')
  @RequirePermissions('settings:view')
  @ApiOperation({ summary: 'Get tenant operational settings' })
  async settings(@CurrentUser() user: AuthUserProfile) {
    return this.companyService.getSettings(user.tenantId);
  }

  @Put('settings')
  @RequirePermissions('settings:manage_settings')
  @ApiOperation({ summary: 'Update tenant operational settings' })
  async updateSettings(
    @CurrentUser() user: AuthUserProfile,
    @Body() dto: UpdateCompanySettingsDto,
  ) {
    return this.companyService.updateSettings(user.tenantId, user.id, dto);
  }

  @Get('warehouses')
  @RequirePermissions('warehouses:view')
  @ApiOperation({ summary: 'List tenant warehouses' })
  async listWarehouses(
    @CurrentUser() user: AuthUserProfile,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const items = await this.companyService.listWarehouses(user.tenantId);
    return hasPaginationQuery(page, limit) ? paginateArray(items, page, limit) : items;
  }

  @Post('warehouses')
  @RequirePermissions('warehouses:create')
  @ApiOperation({ summary: 'Create a warehouse in the authenticated tenant' })
  async createWarehouse(@CurrentUser() user: AuthUserProfile, @Body() dto: CreateWarehouseDto) {
    return this.companyService.createWarehouse(user.tenantId, user.id, dto);
  }
}
