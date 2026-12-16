import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUserProfile } from '@logistics/shared-types';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { hasPaginationQuery, paginateArray } from '../../common/pagination/pagination.util';
import {
  AddTicketCommentDto,
  AssignTicketDto,
  CreateTicketDto,
  ListTicketsQueryDto,
  UpdateTicketStatusDto,
} from './dto/support.dto';
import { SupportService } from './support.service';

@ApiTags('Customer Support')
@ApiBearerAuth()
@Controller('support/tickets')
export class SupportController {
  constructor(private readonly supportService: SupportService) {}

  @Get()
  @RequirePermissions('support:view')
  @ApiOperation({ summary: 'List support tickets, complaints, and shipment disputes' })
  async list(@CurrentUser() user: AuthUserProfile, @Query() query: ListTicketsQueryDto) {
    const items = await this.supportService.listTickets(user.tenantId, query);
    return hasPaginationQuery(query.page, query.limit)
      ? paginateArray(items, query.page, query.limit)
      : items;
  }

  @Get(':id')
  @RequirePermissions('support:view')
  @ApiOperation({ summary: 'Get ticket details, comments, internal notes, and history' })
  getById(@CurrentUser() user: AuthUserProfile, @Param('id') id: string) {
    return this.supportService.getTicket(user.tenantId, id);
  }

  @Post()
  @RequirePermissions('support:create')
  @ApiOperation({ summary: 'Create a support ticket or shipment dispute' })
  create(@CurrentUser() user: AuthUserProfile, @Body() dto: CreateTicketDto) {
    return this.supportService.createTicket(user.tenantId, user.id, dto);
  }

  @Patch(':id/assign')
  @RequirePermissions('support:assign')
  @ApiOperation({ summary: 'Assign ticket to a support or operations user' })
  assign(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Body() dto: AssignTicketDto,
  ) {
    return this.supportService.assignTicket(user.tenantId, id, user.id, dto);
  }

  @Patch(':id/status')
  @RequirePermissions('support:update')
  @ApiOperation({ summary: 'Update ticket status, investigation findings, or resolution' })
  updateStatus(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Body() dto: UpdateTicketStatusDto,
  ) {
    return this.supportService.updateStatus(user.tenantId, id, user.id, dto);
  }

  @Post(':id/comments')
  @RequirePermissions('support:update')
  @ApiOperation({ summary: 'Add a public reply or internal note to a ticket' })
  addComment(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Body() dto: AddTicketCommentDto,
  ) {
    return this.supportService.addComment(user.tenantId, id, user.id, dto);
  }
}
