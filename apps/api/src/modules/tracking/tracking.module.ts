import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PublicTrackingController } from './public-tracking.controller';
import { TrackingGateway } from './tracking.gateway';

@Module({
  imports: [AuthModule],
  controllers: [PublicTrackingController],
  providers: [TrackingGateway],
  exports: [TrackingGateway],
})
export class TrackingModule {}
