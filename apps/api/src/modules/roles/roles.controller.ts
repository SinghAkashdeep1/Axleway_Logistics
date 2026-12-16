import { Body, Controller, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUserProfile, RoleSummary } from '@logistics/shared-types';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import {
  hasPaginationQuery,
  paginateArray,
  type PaginatedResult,
} from '../../common/pagination/pagination.util';
import {
  AssignRolePermissionsDto,
  CreateRoleDto,
  UpdateRoleDto,
  UpdateRoleStatusDto,
} from './dto/role.dto';
import { RolesService } from './roles.service';

@ApiTags('Roles')
@ApiCookieAuth()
@Controller('roles')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get()
  @RequirePermissions('roles:view')
  @ApiOperation({ summary: 'List roles within the authenticated tenant' })
  async list(
    @CurrentUser() user: AuthUserProfile,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ): Promise<RoleSummary[] | PaginatedResult<RoleSummary>> {
    const items = await this.rolesService.listRoles(user.tenantId);
    return hasPaginationQuery(page, limit) ? paginateArray(items, page, limit) : items;
  }

  @Post()
  @RequirePermissions('roles:create')
  @ApiOperation({ summary: 'Create a custom role in the authenticated tenant' })
  async create(
    @CurrentUser() user: AuthUserProfile,
    @Body() dto: CreateRoleDto,
  ): Promise<RoleSummary> {
    return this.rolesService.createRole(user.tenantId, user.id, dto);
  }

  @Patch(':id')
  @RequirePermissions('roles:update')
  @ApiOperation({ summary: 'Update a role in the authenticated tenant' })
  async update(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Body() dto: UpdateRoleDto,
  ): Promise<RoleSummary> {
    return this.rolesService.updateRole(user.tenantId, user.id, id, dto);
  }

  @Patch(':id/status')
  @RequirePermissions('roles:update')
  @ApiOperation({ summary: 'Activate or deactivate a role' })
  async updateStatus(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Body() dto: UpdateRoleStatusDto,
  ): Promise<RoleSummary> {
    return this.rolesService.setRoleStatus(user.tenantId, user.id, id, dto.isActive);
  }

  @Put(':id/permissions')
  @RequirePermissions('roles:assign')
  @ApiOperation({ summary: 'Assign permissions to a role' })
  async assignPermissions(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Body() dto: AssignRolePermissionsDto,
  ): Promise<RoleSummary> {
    return this.rolesService.assignPermissions(user.tenantId, user.id, id, dto.permissionCodes);
  }

  @Post(':id/duplicate')
  @RequirePermissions('roles:create')
  @ApiOperation({ summary: 'Duplicate an existing role and its permissions' })
  async duplicate(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
  ): Promise<RoleSummary> {
    return this.rolesService.duplicateRole(user.tenantId, user.id, id);
  }
}
