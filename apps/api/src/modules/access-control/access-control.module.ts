import { Global, Module } from '@nestjs/common';
import { StoreAccessGuard } from '../../common/guards/store-access.guard';
import { StoreAccessService } from './store-access.service';

@Global()
@Module({
  providers: [StoreAccessService, StoreAccessGuard],
  exports: [StoreAccessService, StoreAccessGuard],
})
export class AccessControlModule {}
