import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUserProfile } from '@logistics/shared-types';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { hasPaginationQuery, paginateArray } from '../../common/pagination/pagination.util';
import { DeliveriesService } from './deliveries.service';
import {
  AdvanceRtoDto,
  AssignDeliveriesDto,
  CapturePodDto,
  ReassignDeliveryDto,
  RecordDeliveryAttemptDto,
} from './dto/delivery.dto';

@ApiTags('Deliveries')
@ApiCookieAuth()
@Controller('deliveries')
export class DeliveriesController {
  constructor(private readonly deliveriesService: DeliveriesService) {}

  @Get()
  @RequirePermissions('deliveries:view')
  @ApiOperation({ summary: 'List delivery assignments' })
  async list(
    @CurrentUser() user: AuthUserProfile,
    @Query('batchCode') batchCode?: string,
    @Query('activeOnly') activeOnly?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const items = await this.deliveriesService.listAssignments(
      user.tenantId,
      batchCode,
      activeOnly !== 'false',
    );
    return hasPaginationQuery(page, limit) ? paginateArray(items, page, limit) : items;
  }

  @Get('kpis')
  @RequirePermissions('deliveries:view')
  @ApiOperation({ summary: 'Operational delivery performance indicators' })
  async kpis(@CurrentUser() user: AuthUserProfile) {
    return this.deliveriesService.getDeliveryKpis(user.tenantId);
  }

  @Post('assign')
  @RequirePermissions('deliveries:assign')
  @ApiOperation({ summary: 'Transactionally assign single or batch shipments to an agent' })
  async assign(@CurrentUser() user: AuthUserProfile, @Body() dto: AssignDeliveriesDto) {
    return this.deliveriesService.assignShipments(user.tenantId, user.id, dto);
  }

  @Post('reassign')
  @RequirePermissions('deliveries:assign')
  @ApiOperation({ summary: 'Reassign an active delivery to a different agent' })
  async reassign(@CurrentUser() user: AuthUserProfile, @Body() dto: ReassignDeliveryDto) {
    return this.deliveriesService.reassignDelivery(
      user.tenantId,
      user.id,
      dto.shipmentId,
      dto.newAgentId,
      dto.notes,
    );
  }

  @Post(':shipmentId/attempt')
  @RequirePermissions('deliveries:update')
  @ApiOperation({ summary: 'Record a delivery attempt with idempotency' })
  async recordAttempt(
    @CurrentUser() user: AuthUserProfile,
    @Param('shipmentId') shipmentId: string,
    @Body() dto: RecordDeliveryAttemptDto,
  ) {
    return this.deliveriesService.recordAttempt(user.tenantId, user.id, shipmentId, dto);
  }

  @Post(':shipmentId/pod')
  @RequirePermissions('deliveries:update')
  @ApiOperation({ summary: 'Capture Proof of Delivery (POD) and mark shipment DELIVERED' })
  async capturePod(
    @CurrentUser() user: AuthUserProfile,
    @Param('shipmentId') shipmentId: string,
    @Body() dto: CapturePodDto,
  ) {
    return this.deliveriesService.capturePod(user.tenantId, user.id, shipmentId, dto);
  }

  @Post(':shipmentId/redeliver')
  @RequirePermissions('deliveries:update')
  @ApiOperation({ summary: 'Schedule redelivery for a failed delivery shipment' })
  async redeliver(@CurrentUser() user: AuthUserProfile, @Param('shipmentId') shipmentId: string) {
    return this.deliveriesService.scheduleRedelivery(user.tenantId, user.id, shipmentId);
  }

  @Post(':shipmentId/rto')
  @RequirePermissions('deliveries:update')
  @ApiOperation({ summary: 'Initiate or advance Return-to-Origin (RTO)' })
  async rto(
    @CurrentUser() user: AuthUserProfile,
    @Param('shipmentId') shipmentId: string,
    @Body() dto: AdvanceRtoDto,
  ) {
    return this.deliveriesService.advanceRto(
      user.tenantId,
      user.id,
      shipmentId,
      dto.targetStatus,
      dto.location,
      dto.reason,
    );
  }
}
