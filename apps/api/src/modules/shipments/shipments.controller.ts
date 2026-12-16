import { Body, Controller, Get, Param, Patch, Post, Query, Res } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { ShipmentStatus } from '@prisma/client';
import type { FastifyReply } from 'fastify';
import type { AuthUserProfile } from '@logistics/shared-types';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import {
  BulkShipmentActionDto,
  CancelShipmentDto,
  CreateExceptionDto,
  CreateShipmentDto,
  ResolveExceptionDto,
  TransitionShipmentDto,
  UpdateShipmentDto,
} from './dto/shipment.dto';
import { ShipmentLifecycleService } from './shipment-lifecycle.service';
import { ShipmentPdfService } from './shipment-pdf.service';
import { ShipmentsService } from './shipments.service';

@ApiTags('Shipments')
@ApiCookieAuth()
@Controller('shipments')
export class ShipmentsController {
  constructor(
    private readonly shipmentsService: ShipmentsService,
    private readonly lifecycleService: ShipmentLifecycleService,
    private readonly pdfService: ShipmentPdfService,
  ) {}

  @Get()
  @RequirePermissions('shipments:view')
  @ApiOperation({ summary: 'List shipments with server-side filtering, sorting, and pagination' })
  async list(
    @CurrentUser() user: AuthUserProfile,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('status') status?: ShipmentStatus,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('customerName') customerName?: string,
    @Query('branchId') branchId?: string,
    @Query('hubId') hubId?: string,
    @Query('sortBy') sortBy?: 'createdAt' | 'status' | 'trackingNumber',
    @Query('sortOrder') sortOrder?: 'asc' | 'desc',
  ) {
    return this.shipmentsService.listShipments(user.tenantId, {
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
      search,
      status,
      dateFrom,
      dateTo,
      customerName,
      branchId,
      hubId,
      sortBy,
      sortOrder,
    });
  }

  @Get('export')
  @RequirePermissions('shipments:export')
  @ApiOperation({ summary: 'Export filtered shipments as CSV' })
  async exportCsv(
    @CurrentUser() user: AuthUserProfile,
    @Res() reply: FastifyReply,
    @Query('search') search?: string,
    @Query('status') status?: ShipmentStatus,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
  ) {
    const csv = await this.shipmentsService.exportShipmentsCsv(user.tenantId, {
      search,
      status,
      dateFrom,
      dateTo,
    });
    const brandSlug =
      (user.branding?.displayName || user.tenantName || 'workspace')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'workspace';
    void reply
      .header('Content-Type', 'text/csv; charset=utf-8')
      .header('Content-Disposition', `attachment; filename="${brandSlug}-shipments-export.csv"`)
      .send(csv);
  }

  @Get(':id')
  @RequirePermissions('shipments:view')
  @ApiOperation({ summary: 'Get full shipment detail workspace data' })
  async getOne(@CurrentUser() user: AuthUserProfile, @Param('id') id: string) {
    const shipment = await this.shipmentsService.getShipmentDetail(user.tenantId, id);
    return {
      ...shipment,
      allowedNextStatuses: this.lifecycleService.getAllowedNextStates(shipment.status),
    };
  }

  @Post(':id/transition')
  @RequirePermissions('shipments:update')
  @ApiOperation({ summary: 'Execute a controlled shipment lifecycle status transition' })
  async transition(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Body() dto: TransitionShipmentDto,
  ) {
    return this.lifecycleService.transitionStatus(user, id, {
      targetStatus: dto.targetStatus as ShipmentStatus,
      location: dto.location,
      description: dto.description,
      reason: dto.reason,
      assignedAgentName: dto.assignedAgentName,
      idempotencyKey: dto.idempotencyKey,
    });
  }

  @Post(':id/exceptions')
  @RequirePermissions('shipments:update')
  @ApiOperation({ summary: 'Log a shipment exception' })
  async createException(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Body() dto: CreateExceptionDto,
  ) {
    return this.lifecycleService.createException(user, id, dto);
  }

  @Patch(':id/exceptions/:exceptionId')
  @RequirePermissions('shipments:update')
  @ApiOperation({ summary: 'Resolve a shipment exception' })
  async resolveException(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Param('exceptionId') exceptionId: string,
    @Body() dto: ResolveExceptionDto,
  ) {
    return this.lifecycleService.resolveException(user, id, exceptionId, dto.resolution);
  }

  @Post()
  @RequirePermissions('shipments:create')
  @ApiOperation({ summary: 'Create a shipment with concurrency-safe reference & tracking number' })
  async create(@CurrentUser() user: AuthUserProfile, @Body() dto: CreateShipmentDto) {
    return this.shipmentsService.createShipment(user.tenantId, user.id, dto);
  }

  @Patch(':id')
  @RequirePermissions('shipments:update')
  @ApiOperation({ summary: 'Edit shipment details' })
  async update(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Body() dto: UpdateShipmentDto,
  ) {
    return this.shipmentsService.updateShipment(user.tenantId, user.id, id, dto);
  }

  @Post(':id/cancel')
  @RequirePermissions('shipments:update')
  @ApiOperation({ summary: 'Cancel an eligible shipment with reason' })
  async cancel(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Body() dto: CancelShipmentDto,
  ) {
    return this.shipmentsService.cancelShipment(user.tenantId, user.id, id, dto.reason);
  }

  @Post('bulk-action')
  @RequirePermissions('shipments:update')
  @ApiOperation({ summary: 'Execute transaction-safe bulk shipment actions' })
  async bulkAction(@CurrentUser() user: AuthUserProfile, @Body() dto: BulkShipmentActionDto) {
    return this.shipmentsService.executeBulkAction(user.tenantId, user.id, dto);
  }

  @Get(':id/label.pdf')
  @RequirePermissions('shipments:view')
  @ApiOperation({ summary: 'Generate printable 4x6 shipment label PDF' })
  async labelPdf(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Res() reply: FastifyReply,
  ) {
    const shipment = await this.shipmentsService.getShipmentDetail(user.tenantId, id);
    const buffer = await this.pdfService.generateLabelPdf(
      shipment,
      user.branding ?? { displayName: user.tenantName },
    );
    void reply
      .header('Content-Type', 'application/pdf')
      .header('Content-Disposition', `inline; filename="label-${shipment.trackingNumber}.pdf"`)
      .send(buffer);
  }

  @Get(':id/invoice.pdf')
  @RequirePermissions('shipments:view')
  @ApiOperation({ summary: 'Generate printable A4 shipment invoice PDF' })
  async invoicePdf(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Res() reply: FastifyReply,
  ) {
    const shipment = await this.shipmentsService.getShipmentDetail(user.tenantId, id);
    const buffer = await this.pdfService.generateInvoicePdf(
      shipment,
      user.branding ?? { displayName: user.tenantName },
    );
    void reply
      .header('Content-Type', 'application/pdf')
      .header('Content-Disposition', `inline; filename="invoice-${shipment.trackingNumber}.pdf"`)
      .send(buffer);
  }
}
