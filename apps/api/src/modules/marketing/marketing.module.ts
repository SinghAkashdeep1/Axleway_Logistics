import { Module } from '@nestjs/common';
import { MarketingController, PublicPlansController } from './marketing.controller';
import { MarketingService } from './marketing.service';

@Module({
  controllers: [MarketingController, PublicPlansController],
  providers: [MarketingService],
})
export class MarketingModule {}
