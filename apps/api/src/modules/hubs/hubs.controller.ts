import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUserProfile } from '@logistics/shared-types';
import {
  CurrentUser,
  RequireLocationAccess,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import { hasPaginationQuery, paginateArray } from '../../common/pagination/pagination.util';
import { CreateHubDto, HubOperationDto, UpdateHubDto } from './dto/hub.dto';
import { HubsService } from './hubs.service';

@ApiTags('Hubs')
@ApiCookieAuth()
@Controller('hubs')
export class HubsController {
  constructor(private readonly hubsService: HubsService) {}

  @Get()
  @RequirePermissions('hubs:view')
  @ApiOperation({
    summary: 'List hubs in the authenticated tenant (filtered by assigned locations)',
  })
  async list(
    @CurrentUser() user: AuthUserProfile,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const items = await this.hubsService.listHubs(user);
    return hasPaginationQuery(page, limit) ? paginateArray(items, page, limit) : items;
  }

  @Get(':id')
  @RequirePermissions('hubs:view')
  @RequireLocationAccess('HUB', 'id')
  @ApiOperation({ summary: 'Get hub details, staff, zones, and transfer history' })
  async getOne(@CurrentUser() user: AuthUserProfile, @Param('id') id: string) {
    return this.hubsService.getHubDetail(user.tenantId, id);
  }

  @Post()
  @RequirePermissions('hubs:create')
  @ApiOperation({ summary: 'Create a new hub' })
  async create(@CurrentUser() user: AuthUserProfile, @Body() dto: CreateHubDto) {
    return this.hubsService.createHub(user.tenantId, user.id, dto);
  }

  @Patch(':id')
  @RequirePermissions('hubs:update')
  @RequireLocationAccess('HUB', 'id')
  @ApiOperation({ summary: 'Update hub configuration or status' })
  async update(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Body() dto: UpdateHubDto,
  ) {
    return this.hubsService.updateHub(user.tenantId, user.id, id, dto);
  }

  @Post(':id/operations')
  @RequirePermissions('hubs:update')
  @RequireLocationAccess('HUB', 'id')
  @ApiOperation({ summary: 'Execute hub receive, scan, dispatch, or hub-to-hub transfer' })
  async operate(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Body() dto: HubOperationDto,
  ) {
    return this.hubsService.executeHubOperation(user.tenantId, user.id, id, dto);
  }
}
