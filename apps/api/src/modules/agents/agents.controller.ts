import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUserProfile } from '@logistics/shared-types';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { hasPaginationQuery, paginateArray } from '../../common/pagination/pagination.util';
import { AgentsService } from './agents.service';
import { CreateAgentDto, UpdateAgentDto } from './dto/agent.dto';

@ApiTags('Delivery Agents')
@ApiCookieAuth()
@Controller('agents')
export class AgentsController {
  constructor(private readonly agentsService: AgentsService) {}

  @Get('me/dashboard')
  @ApiOperation({ summary: 'Mobile-first agent dashboard for the authenticated delivery agent' })
  async myDashboard(@CurrentUser() user: AuthUserProfile) {
    return this.agentsService.getMyDashboard(user.tenantId, user.id);
  }

  @Get()
  @RequirePermissions('agents:view')
  @ApiOperation({ summary: 'List delivery agents in the authenticated tenant' })
  async list(
    @CurrentUser() user: AuthUserProfile,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const items = await this.agentsService.listAgents(user.tenantId);
    return hasPaginationQuery(page, limit) ? paginateArray(items, page, limit) : items;
  }

  @Get(':id')
  @RequirePermissions('agents:view')
  @ApiOperation({ summary: 'Get agent profile, delivery history, and performance' })
  async getOne(@CurrentUser() user: AuthUserProfile, @Param('id') id: string) {
    return this.agentsService.getAgentDetail(user.tenantId, id);
  }

  @Post()
  @RequirePermissions('agents:create')
  @ApiOperation({ summary: 'Create a delivery agent profile' })
  async create(@CurrentUser() user: AuthUserProfile, @Body() dto: CreateAgentDto) {
    return this.agentsService.createAgent(user.tenantId, user.id, dto);
  }

  @Patch(':id')
  @RequirePermissions('agents:update')
  @ApiOperation({ summary: 'Update agent profile, hub/zone assignment, availability, or status' })
  async update(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Body() dto: UpdateAgentDto,
  ) {
    return this.agentsService.updateAgent(user.tenantId, user.id, id, dto);
  }
}
