import { BadRequestException, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import '@fastify/multipart';
import type { AuthUserProfile } from '@logistics/shared-types';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { hasPaginationQuery, paginateArray } from '../../common/pagination/pagination.util';
import { BulkImportsService } from './bulk-imports.service';

@ApiTags('Bulk Imports')
@ApiCookieAuth()
@Controller('bulk-imports')
export class BulkImportsController {
  constructor(private readonly bulkImportsService: BulkImportsService) {}

  @Post('preview')
  @RequirePermissions('shipments:create')
  @ApiOperation({ summary: 'Upload CSV/Excel file and return headers, mapping, and 5-row preview' })
  async preview(@Req() req: FastifyRequest) {
    const file = await req.file();
    if (!file) {
      throw new BadRequestException({
        code: 'FILE_REQUIRED',
        message: 'Spreadsheet file is required',
      });
    }
    const buffer = await file.toBuffer();
    return this.bulkImportsService.previewFile(buffer, file.filename);
  }

  @Post('jobs')
  @RequirePermissions('shipments:create')
  @ApiOperation({ summary: 'Enqueue background BullMQ shipment import job' })
  async createJob(@CurrentUser() user: AuthUserProfile, @Req() req: FastifyRequest) {
    const file = await req.file();
    if (!file) {
      throw new BadRequestException({
        code: 'FILE_REQUIRED',
        message: 'Spreadsheet file is required',
      });
    }
    const buffer = await file.toBuffer();

    let columnMapping: Record<string, string> = {};
    const mappingField = file.fields?.columnMapping as { value?: string } | undefined;
    if (mappingField && typeof mappingField.value === 'string') {
      try {
        columnMapping = JSON.parse(mappingField.value) as Record<string, string>;
      } catch {
        throw new BadRequestException({
          code: 'INVALID_MAPPING',
          message: 'columnMapping must be valid JSON',
        });
      }
    }

    return this.bulkImportsService.createImportJob(
      user.tenantId,
      user.id,
      file.filename,
      buffer,
      columnMapping,
    );
  }

  @Get('jobs')
  @RequirePermissions('shipments:view')
  @ApiOperation({ summary: 'List bulk shipment import jobs' })
  async listJobs(
    @CurrentUser() user: AuthUserProfile,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const items = await this.bulkImportsService.listJobs(user.tenantId);
    return hasPaginationQuery(page, limit) ? paginateArray(items, page, limit) : items;
  }

  @Get('jobs/:id')
  @RequirePermissions('shipments:view')
  @ApiOperation({ summary: 'Get bulk import job status, summary, and row errors' })
  async getJob(@CurrentUser() user: AuthUserProfile, @Param('id') id: string) {
    return this.bulkImportsService.getJobDetail(user.tenantId, id);
  }
}
