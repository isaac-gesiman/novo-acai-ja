import { Module } from '@nestjs/common';
import { StorePanelController } from './store-panel.controller';
import { StorePanelService } from './store-panel.service';

@Module({
  controllers: [StorePanelController],
  providers: [StorePanelService],
  exports: [StorePanelService],
})
export class StorePanelModule {}
