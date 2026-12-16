import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { TrackingModule } from '../tracking/tracking.module';
import { BulkImportsController } from './bulk-imports.controller';
import { BulkImportsService } from './bulk-imports.service';
import { ShipmentLifecycleService } from './shipment-lifecycle.service';
import { ShipmentPdfService } from './shipment-pdf.service';
import { ShipmentsController } from './shipments.controller';
import { ShipmentsService } from './shipments.service';

@Module({
  imports: [TrackingModule, NotificationsModule],
  controllers: [ShipmentsController, BulkImportsController],
  providers: [ShipmentsService, ShipmentLifecycleService, ShipmentPdfService, BulkImportsService],
  exports: [ShipmentsService, ShipmentLifecycleService],
})
export class ShipmentsModule {}
