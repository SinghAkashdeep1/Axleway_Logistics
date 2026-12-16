import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUserProfile } from '@logistics/shared-types';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { hasPaginationQuery, paginateArray } from '../../common/pagination/pagination.util';
import { BranchesService } from './branches.service';
import { CreateBranchDto, UpdateBranchDto, UpdateBranchStatusDto } from './dto/branch.dto';

@ApiTags('Branches')
@ApiCookieAuth()
@Controller('branches')
export class BranchesController {
  constructor(private readonly branchesService: BranchesService) {}

  @Get()
  @RequirePermissions('branches:view')
  @ApiOperation({ summary: 'List branches in the authenticated tenant' })
  async list(
    @CurrentUser() user: AuthUserProfile,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const items = await this.branchesService.listBranches(user.tenantId);
    return hasPaginationQuery(page, limit) ? paginateArray(items, page, limit) : items;
  }

  @Get(':id')
  @RequirePermissions('branches:view')
  @ApiOperation({ summary: 'Get branch detail with associated users and hubs' })
  async getOne(@CurrentUser() user: AuthUserProfile, @Param('id') id: string) {
    return this.branchesService.getBranchDetail(user.tenantId, id);
  }

  @Post()
  @RequirePermissions('branches:create')
  @ApiOperation({ summary: 'Create a branch in the authenticated tenant' })
  async create(@CurrentUser() user: AuthUserProfile, @Body() dto: CreateBranchDto) {
    return this.branchesService.createBranch(user.tenantId, user.id, dto);
  }

  @Patch(':id')
  @RequirePermissions('branches:update')
  @ApiOperation({ summary: 'Update branch details and operating configuration' })
  async update(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Body() dto: UpdateBranchDto,
  ) {
    return this.branchesService.updateBranch(user.tenantId, user.id, id, dto);
  }

  @Patch(':id/status')
  @RequirePermissions('branches:update')
  @ApiOperation({ summary: 'Activate or deactivate a branch' })
  async updateStatus(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Body() dto: UpdateBranchStatusDto,
  ) {
    return this.branchesService.setBranchStatus(user.tenantId, user.id, id, dto.isActive);
  }
}
