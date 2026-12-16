import { Global, Module } from '@nestjs/common';
import {
  EmailNotificationAdapter,
  SmsNotificationAdapter,
  WhatsappNotificationAdapter,
} from './notification-adapters';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';

@Global()
@Module({
  controllers: [NotificationsController],
  providers: [
    NotificationsService,
    EmailNotificationAdapter,
    SmsNotificationAdapter,
    WhatsappNotificationAdapter,
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
