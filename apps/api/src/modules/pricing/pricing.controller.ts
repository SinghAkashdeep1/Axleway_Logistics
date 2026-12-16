import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { hasPaginationQuery, paginateArray } from '../../common/pagination/pagination.util';
import type { AuthUserProfile } from '@logistics/shared-types';
import {
  CalculateChargeDto,
  CreateAdditionalChargeDto,
  CreateRateCardDto,
} from './dto/pricing.dto';
import { PricingService } from './pricing.service';

@ApiTags('Pricing')
@ApiBearerAuth()
@Controller('pricing')
export class PricingController {
  constructor(private readonly pricingService: PricingService) {}

  @Get('rate-cards')
  @RequirePermissions('pricing:view')
  @ApiOperation({ summary: 'List versioned rate cards for current tenant' })
  async listRateCards(
    @CurrentUser() user: AuthUserProfile,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const items = await this.pricingService.listRateCards(user.tenantId);
    return hasPaginationQuery(page, limit) ? paginateArray(items, page, limit) : items;
  }

  @Post('rate-cards')
  @RequirePermissions('pricing:create')
  @ApiOperation({ summary: 'Create or publish a new version of a rate card' })
  createRateCard(@CurrentUser() user: AuthUserProfile, @Body() dto: CreateRateCardDto) {
    return this.pricingService.createRateCard(user.tenantId, dto);
  }

  @Get('charges')
  @RequirePermissions('pricing:view')
  @ApiOperation({ summary: 'List additional charges for current tenant' })
  async listCharges(
    @CurrentUser() user: AuthUserProfile,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const items = await this.pricingService.listAdditionalCharges(user.tenantId);
    return hasPaginationQuery(page, limit) ? paginateArray(items, page, limit) : items;
  }

  @Post('charges')
  @RequirePermissions('pricing:create')
  @ApiOperation({ summary: 'Create or update an additional charge' })
  createCharge(@CurrentUser() user: AuthUserProfile, @Body() dto: CreateAdditionalChargeDto) {
    return this.pricingService.createAdditionalCharge(user.tenantId, dto);
  }

  @Post('calculate')
  @RequirePermissions('pricing:view')
  @ApiOperation({ summary: 'Deterministically calculate shipment charges in USD' })
  calculate(@CurrentUser() user: AuthUserProfile, @Body() dto: CalculateChargeDto) {
    return this.pricingService.calculateCharge(user.tenantId, dto);
  }
}
