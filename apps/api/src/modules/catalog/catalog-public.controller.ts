import { Controller, Get, Param } from '@nestjs/common';
import { Public } from '../../common/decorators/public.decorator';
import { CatalogService } from './catalog.service';

@Controller()
export class CatalogPublicController {
  constructor(private readonly catalogService: CatalogService) {}

  @Public()
  @Get('catalog/reference')
  getReferenceCatalog() {
    return this.catalogService.getReferenceCatalog();
  }

  @Public()
  @Get('catalog/ingredient-categories')
  listIngredientCategories() {
    return this.catalogService.listIngredientCategories();
  }

  @Public()
  @Get('stores/public/:slug/catalog')
  getPublicStoreCatalog(@Param('slug') slug: string) {
    return this.catalogService.getPublicStoreCatalog(slug);
  }
}
