import { Module } from '@nestjs/common';
import { CatalogPublicController } from './catalog-public.controller';
import { CatalogStoreController } from './catalog-store.controller';
import { CatalogProductsController } from './catalog-products.controller';
import { CatalogService } from './catalog.service';
import { CatalogConfigService } from './catalog-config.service';

@Module({
  controllers: [
    CatalogPublicController,
    CatalogStoreController,
    CatalogProductsController,
  ],
  providers: [CatalogService, CatalogConfigService],
  exports: [CatalogService, CatalogConfigService],
})
export class CatalogModule {}
