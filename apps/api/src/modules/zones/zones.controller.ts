import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUserProfile } from '@logistics/shared-types';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { hasPaginationQuery, paginateArray } from '../../common/pagination/pagination.util';
import { CreateHubRouteDto, CreateZoneDto, UpdateHubRouteDto, UpdateZoneDto } from './dto/zone.dto';
import { ZonesService } from './zones.service';

@ApiTags('Zones & Routes')
@ApiCookieAuth()
@Controller('zones')
export class ZonesController {
  constructor(private readonly zonesService: ZonesService) {}

  @Get()
  @RequirePermissions('zones:view')
  @ApiOperation({ summary: 'List delivery zones' })
  async list(
    @CurrentUser() user: AuthUserProfile,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const items = await this.zonesService.listZones(user.tenantId);
    return hasPaginationQuery(page, limit) ? paginateArray(items, page, limit) : items;
  }

  @Post()
  @RequirePermissions('zones:create')
  @ApiOperation({ summary: 'Create delivery zone with postal codes and supported services' })
  async create(@CurrentUser() user: AuthUserProfile, @Body() dto: CreateZoneDto) {
    return this.zonesService.createZone(user.tenantId, dto);
  }

  @Patch(':id')
  @RequirePermissions('zones:update')
  @ApiOperation({ summary: 'Update zone boundaries, postal codes, services, or activation' })
  async update(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Body() dto: UpdateZoneDto,
  ) {
    return this.zonesService.updateZone(user.tenantId, id, dto);
  }

  @Get('serviceability')
  @RequirePermissions('zones:view')
  @ApiOperation({ summary: 'Check serviceability by postal code and optional service level' })
  async checkServiceability(
    @CurrentUser() user: AuthUserProfile,
    @Query('postalCode') postalCode: string,
    @Query('service') service?: string,
  ) {
    return this.zonesService.checkServiceability(user.tenantId, postalCode ?? '', service);
  }

  @Get('routes')
  @RequirePermissions('zones:view')
  @ApiOperation({ summary: 'List configured hub-to-hub routes' })
  async listRoutes(
    @CurrentUser() user: AuthUserProfile,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const items = await this.zonesService.listRoutes(user.tenantId);
    return hasPaginationQuery(page, limit) ? paginateArray(items, page, limit) : items;
  }

  @Post('routes')
  @RequirePermissions('zones:create')
  @ApiOperation({ summary: 'Configure a hub-to-hub route' })
  async createRoute(@CurrentUser() user: AuthUserProfile, @Body() dto: CreateHubRouteDto) {
    return this.zonesService.createRoute(user.tenantId, dto);
  }

  @Patch('routes/:id')
  @RequirePermissions('zones:update')
  @ApiOperation({ summary: 'Update hub-to-hub route configuration' })
  async updateRoute(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Body() dto: UpdateHubRouteDto,
  ) {
    return this.zonesService.updateRoute(user.tenantId, id, dto);
  }
}
