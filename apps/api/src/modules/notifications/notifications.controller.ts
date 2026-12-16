import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUserProfile } from '@logistics/shared-types';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { hasPaginationQuery, paginateArray } from '../../common/pagination/pagination.util';
import {
  CreateNotificationTemplateDto,
  DispatchNotificationDto,
  ListInAppNotificationsQueryDto,
  ListNotificationLogsQueryDto,
} from './dto/notifications.dto';
import { NotificationsService } from './notifications.service';

@ApiTags('Notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get('templates')
  @RequirePermissions('notifications:view')
  @ApiOperation({ summary: 'List notification templates for current tenant' })
  async listTemplates(
    @CurrentUser() user: AuthUserProfile,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const items = await this.notificationsService.listTemplates(user.tenantId);
    return hasPaginationQuery(page, limit) ? paginateArray(items, page, limit) : items;
  }

  @Post('templates')
  @RequirePermissions('notifications:create')
  @ApiOperation({ summary: 'Create or update a tenant notification template' })
  upsertTemplate(@CurrentUser() user: AuthUserProfile, @Body() dto: CreateNotificationTemplateDto) {
    return this.notificationsService.upsertTemplate(user.tenantId, dto);
  }

  @Get('logs')
  @RequirePermissions('notifications:view')
  @ApiOperation({ summary: 'List notification delivery history and dead-letter logs' })
  async listLogs(
    @CurrentUser() user: AuthUserProfile,
    @Query() query: ListNotificationLogsQueryDto,
  ) {
    const items = await this.notificationsService.listLogs(user.tenantId, query);
    return hasPaginationQuery(query.page, query.limit)
      ? paginateArray(items, query.page, query.limit)
      : items;
  }

  @Post('dispatch')
  @RequirePermissions('notifications:create')
  @ApiOperation({ summary: 'Enqueue an asynchronous notification via BullMQ' })
  dispatch(@CurrentUser() user: AuthUserProfile, @Body() dto: DispatchNotificationDto) {
    return this.notificationsService.enqueueNotification(user.tenantId, dto);
  }

  @Get('in-app')
  @ApiOperation({ summary: 'List in-app activity notifications for the current user' })
  listInApp(
    @CurrentUser() user: AuthUserProfile,
    @Query() query: ListInAppNotificationsQueryDto,
  ) {
    return this.notificationsService.listInAppNotifications(user, query);
  }

  @Get('in-app/unread-count')
  @ApiOperation({ summary: 'Get unread in-app notification count for the current user' })
  getUnreadCount(@CurrentUser() user: AuthUserProfile) {
    return this.notificationsService.getUnreadCount(user);
  }

  @Patch('in-app/:id/read')
  @ApiOperation({ summary: 'Mark an in-app notification as read' })
  markInAppAsRead(@CurrentUser() user: AuthUserProfile, @Param('id') id: string) {
    return this.notificationsService.markInAppAsRead(user, id);
  }

  @Post('in-app/read-all')
  @ApiOperation({ summary: 'Mark all in-app notifications as read' })
  markAllInAppAsRead(@CurrentUser() user: AuthUserProfile) {
    return this.notificationsService.markAllInAppAsRead(user);
  }
}
