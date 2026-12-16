import { Body, Controller, Get, Param, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUserProfile } from '@logistics/shared-types';
import { ReportType } from '@prisma/client';
import type { FastifyReply } from 'fastify';
import {
  CurrentUser,
  RequirePermissions,
  RequirePlatformAdmin,
} from '../../common/decorators/auth.decorators';
import { hasPaginationQuery, paginateArray } from '../../common/pagination/pagination.util';
import { AnalyticsFilterDto, CreateExportJobDto } from './dto/reports.dto';
import { ReportsService } from './reports.service';

@ApiTags('Reports & Analytics')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('analytics')
  @RequirePermissions('reports:view')
  @ApiOperation({ summary: 'Get aggregated company dashboard and operational analytics' })
  getAnalytics(@CurrentUser() user: AuthUserProfile, @Query() filter: AnalyticsFilterDto) {
    return this.reportsService.getCompanyAnalytics(user.tenantId, filter);
  }

  @Get('super-admin')
  @RequirePlatformAdmin()
  @ApiOperation({ summary: 'Get Super Admin platform-wide analytics' })
  getSuperAdminAnalytics() {
    return this.reportsService.getSuperAdminAnalytics();
  }

  @Get('preview/:reportType')
  @RequirePermissions('reports:view')
  @ApiOperation({ summary: 'Preview report rows with database-level filtering' })
  async preview(
    @CurrentUser() user: AuthUserProfile,
    @Param('reportType') reportType: ReportType,
    @Query() filter: AnalyticsFilterDto,
  ) {
    const rows = await this.reportsService.getReportPreview(user.tenantId, reportType, filter);
    return hasPaginationQuery(filter.page, filter.limit)
      ? paginateArray<unknown>(rows as unknown[], filter.page, filter.limit)
      : rows;
  }

  @Get('exports')
  @RequirePermissions('reports:view')
  @ApiOperation({ summary: 'List asynchronous report export jobs' })
  async listExports(
    @CurrentUser() user: AuthUserProfile,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const items = await this.reportsService.listExportJobs(user.tenantId);
    return hasPaginationQuery(page, limit) ? paginateArray(items, page, limit) : items;
  }

  @Post('exports')
  @RequirePermissions('reports:export')
  @ApiOperation({ summary: 'Enqueue an asynchronous CSV or XLSX report export' })
  createExport(@CurrentUser() user: AuthUserProfile, @Body() dto: CreateExportJobDto) {
    return this.reportsService.createExportJob(user.tenantId, user.id, dto);
  }

  @Get('exports/:id/download')
  @RequirePermissions('reports:export')
  @ApiOperation({ summary: 'Download a completed export file' })
  async downloadExport(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Res() reply: FastifyReply,
  ) {
    const file = await this.reportsService.getExportDownload(user.tenantId, id);
    reply
      .header('Content-Type', file.contentType)
      .header('Content-Disposition', `attachment; filename="${file.fileName}"`)
      .send(file.buffer);
  }
}
