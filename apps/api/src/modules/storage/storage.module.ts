import { Global, Module } from '@nestjs/common';
import { PrivateStorageService } from './private-storage.service';
import { PublicMediaService } from './public-media.service';

@Global()
@Module({
  providers: [PrivateStorageService, PublicMediaService],
  exports: [PrivateStorageService, PublicMediaService],
})
export class StorageModule {}
