import { Body, Controller, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUserProfile, TenantUserSummary } from '@logistics/shared-types';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { hasPaginationQuery, paginateArray } from '../../common/pagination/pagination.util';
import {
  AssignUserLocationsDto,
  AssignUserRolesDto,
  CreateUserDto,
  InviteUserDto,
  UpdateUserDto,
  UpdateUserStatusDto,
} from './dto/user.dto';
import { UsersService } from './users.service';

@ApiTags('Users')
@ApiCookieAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @RequirePermissions('users:view')
  @ApiOperation({ summary: 'List users in the authenticated tenant' })
  async list(
    @CurrentUser() user: AuthUserProfile,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
  ) {
    return this.usersService.listUsers(
      user.tenantId,
      page ? Number(page) : 1,
      limit ? Number(limit) : 20,
      search,
      user,
    );
  }

  @Get(':id')
  @RequirePermissions('users:view')
  @ApiOperation({ summary: 'Get user details within the authenticated tenant' })
  async getOne(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
  ): Promise<TenantUserSummary> {
    return this.usersService.getUserById(user.tenantId, id, user);
  }

  @Post()
  @RequirePermissions('users:create')
  @ApiOperation({ summary: 'Create a user in the authenticated tenant' })
  async create(
    @CurrentUser() user: AuthUserProfile,
    @Body() dto: CreateUserDto,
  ): Promise<TenantUserSummary> {
    return this.usersService.createUser(user.tenantId, user.id, dto);
  }

  @Post('invite')
  @RequirePermissions('users:create')
  @ApiOperation({ summary: 'Invite a new user to the authenticated tenant' })
  async invite(@CurrentUser() user: AuthUserProfile, @Body() dto: InviteUserDto) {
    return this.usersService.inviteUser(user.tenantId, user.id, dto);
  }

  @Post(':id/invite-link')
  @RequirePermissions('users:update')
  @ApiOperation({ summary: 'Generate a fresh invite link for an invited user' })
  async regenerateInviteLink(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
  ) {
    return this.usersService.regenerateInviteLink(user.tenantId, user.id, id, user);
  }

  @Patch(':id')
  @RequirePermissions('users:update')
  @ApiOperation({ summary: 'Update user profile' })
  async update(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
  ): Promise<TenantUserSummary> {
    return this.usersService.updateUser(user.tenantId, user.id, id, dto, user);
  }

  @Patch(':id/status')
  @RequirePermissions('users:update')
  @ApiOperation({ summary: 'Activate, suspend, or deactivate a user' })
  async updateStatus(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Body() dto: UpdateUserStatusDto,
  ): Promise<TenantUserSummary> {
    return this.usersService.updateUserStatus(user.tenantId, user.id, id, dto.status, dto.reason, user);
  }

  @Put(':id/roles')
  @RequirePermissions('users:assign')
  @ApiOperation({ summary: 'Assign roles to a user' })
  async assignRoles(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Body() dto: AssignUserRolesDto,
  ): Promise<TenantUserSummary> {
    return this.usersService.assignRoles(user.tenantId, user.id, id, dto.roleIds, user);
  }

  @Put(':id/locations')
  @RequirePermissions('users:assign')
  @ApiOperation({ summary: 'Assign branch, hub, warehouse, or zone restrictions to a user' })
  async assignLocations(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Body() dto: AssignUserLocationsDto,
  ): Promise<TenantUserSummary> {
    return this.usersService.assignLocations(user.tenantId, user.id, id, dto.locations, user);
  }

  @Get(':id/activity')
  @RequirePermissions('users:view')
  @ApiOperation({ summary: 'Get login and audit activity for a user' })
  async activity(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const result = await this.usersService.getUserActivity(user.tenantId, id, user);
    return hasPaginationQuery(page, limit) ? paginateArray(result.audits, page, limit) : result;
  }
}
