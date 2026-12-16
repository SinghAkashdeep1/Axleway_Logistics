import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { PickupStatus } from '@prisma/client';
import type { AuthUserProfile } from '@logistics/shared-types';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { hasPaginationQuery, paginateArray } from '../../common/pagination/pagination.util';
import {
  AssignPickupAgentDto,
  ConfirmPickupDto,
  CreatePickupDto,
  FailPickupDto,
  SchedulePickupDto,
} from './dto/pickup.dto';
import { PickupsService } from './pickups.service';

@ApiTags('Pickups')
@ApiCookieAuth()
@Controller('pickups')
export class PickupsController {
  constructor(private readonly pickupsService: PickupsService) {}

  @Get()
  @RequirePermissions('pickups:view')
  @ApiOperation({ summary: 'List pickup requests' })
  async list(
    @CurrentUser() user: AuthUserProfile,
    @Query('status') status?: PickupStatus,
    @Query('agentId') agentId?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const items = await this.pickupsService.listPickups(user.tenantId, status, agentId);
    return hasPaginationQuery(page, limit) ? paginateArray(items, page, limit) : items;
  }

  @Post()
  @RequirePermissions('pickups:create')
  @ApiOperation({ summary: 'Create a pickup request' })
  async create(@CurrentUser() user: AuthUserProfile, @Body() dto: CreatePickupDto) {
    return this.pickupsService.createPickup(user.tenantId, user.id, dto);
  }

  @Patch(':id/schedule')
  @RequirePermissions('pickups:update')
  @ApiOperation({ summary: 'Schedule pickup window' })
  async schedule(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Body() dto: SchedulePickupDto,
  ) {
    return this.pickupsService.schedulePickup(user.tenantId, id, dto.scheduledAt, dto.notes);
  }

  @Post(':id/assign')
  @RequirePermissions('pickups:assign')
  @ApiOperation({ summary: 'Assign pickup agent transactionally' })
  async assign(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Body() dto: AssignPickupAgentDto,
  ) {
    return this.pickupsService.assignAgent(user.tenantId, user.id, id, dto.agentId);
  }

  @Post(':id/confirm')
  @RequirePermissions('pickups:update')
  @ApiOperation({ summary: 'Idempotent pickup confirmation' })
  async confirm(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Body() dto: ConfirmPickupDto,
  ) {
    return this.pickupsService.confirmPickup(
      user.tenantId,
      user.id,
      id,
      dto.notes,
      dto.idempotencyKey,
    );
  }

  @Post(':id/fail')
  @RequirePermissions('pickups:update')
  @ApiOperation({ summary: 'Record pickup failure with reason' })
  async fail(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Body() dto: FailPickupDto,
  ) {
    return this.pickupsService.failPickup(
      user.tenantId,
      user.id,
      id,
      dto.failureReason,
      dto.notes,
      dto.idempotencyKey,
    );
  }
}
