import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUserProfile } from '@logistics/shared-types';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { AuditService } from './audit.service';

@ApiTags('Audit Trails')
@ApiBearerAuth()
@Controller('audit')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get('logs')
  @RequirePermissions('audit:view')
  @ApiOperation({ summary: 'Query immutable audit trail logs for current tenant' })
  listLogs(
    @CurrentUser() user: AuthUserProfile,
    @Query('resourceType') resourceType?: string,
    @Query('action') action?: string,
    @Query('actorUserId') actorUserId?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.auditService.listLogs(user.tenantId, {
      resourceType,
      action,
      actorUserId,
      dateFrom,
      dateTo,
      page,
      limit,
    });
  }
}
