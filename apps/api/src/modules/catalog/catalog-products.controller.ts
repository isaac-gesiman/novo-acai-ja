import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Req,
} from '@nestjs/common';
import { Request } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequireStorePermission } from '../../common/decorators/require-store-permission.decorator';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { getAuditContext } from '../../common/utils/request.util';
import { CatalogConfigService } from './catalog-config.service';
import {
  AttachCustomizationGroupDto,
  UpdateProductCustomizationGroupDto,
  UpsertSizeCustomizationLimitDto,
} from './dto/customization.dto';
import {
  AddProductIngredientDto,
  CreateProductSizeDto,
  CreateProductVariantDto,
  UpdateProductIngredientDto,
  UpdateProductSizeAvailabilityDto,
  UpdateProductSizeDto,
  UpdateProductVariantDto,
} from './dto/product-config.dto';

@Controller('stores/:storeId/products')
export class CatalogProductsController {
  constructor(private readonly catalogConfigService: CatalogConfigService) {}

  // -------------------- Tamanhos --------------------

  @Get(':productId/sizes')
  @RequireStorePermission('store_catalog.view')
  listSizes(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('productId', new ParseUUIDPipe({ version: '4' })) productId: string,
    @Req() request: Request,
  ) {
    return this.catalogConfigService.listSizes(user, storeId, productId, getAuditContext(request));
  }

  @Post(':productId/sizes')
  @RequireStorePermission('store_catalog.manage')
  createSize(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('productId', new ParseUUIDPipe({ version: '4' })) productId: string,
    @Body() dto: CreateProductSizeDto,
    @Req() request: Request,
  ) {
    return this.catalogConfigService.createSize(
      user,
      storeId,
      productId,
      dto,
      getAuditContext(request),
    );
  }

  @Patch(':productId/sizes/:sizeId')
  @RequireStorePermission('store_catalog.manage')
  updateSize(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('productId', new ParseUUIDPipe({ version: '4' })) productId: string,
    @Param('sizeId', new ParseUUIDPipe({ version: '4' })) sizeId: string,
    @Body() dto: UpdateProductSizeDto,
    @Req() request: Request,
  ) {
    return this.catalogConfigService.updateSize(
      user,
      storeId,
      productId,
      sizeId,
      dto,
      getAuditContext(request),
    );
  }

  @Patch(':productId/sizes/:sizeId/availability')
  @RequireStorePermission('store_products.availability')
  updateSizeAvailability(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('productId', new ParseUUIDPipe({ version: '4' })) productId: string,
    @Param('sizeId', new ParseUUIDPipe({ version: '4' })) sizeId: string,
    @Body() dto: UpdateProductSizeAvailabilityDto,
    @Req() request: Request,
  ) {
    return this.catalogConfigService.updateSizeAvailability(
      user,
      storeId,
      productId,
      sizeId,
      dto.isActive,
      getAuditContext(request),
    );
  }

  @Delete(':productId/sizes/:sizeId')
  @RequireStorePermission('store_catalog.manage')
  deleteSize(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('productId', new ParseUUIDPipe({ version: '4' })) productId: string,
    @Param('sizeId', new ParseUUIDPipe({ version: '4' })) sizeId: string,
    @Req() request: Request,
  ) {
    return this.catalogConfigService.deleteSize(
      user,
      storeId,
      productId,
      sizeId,
      getAuditContext(request),
    );
  }

  // -------------------- Variações do produto --------------------

  @Get(':productId/variants')
  @RequireStorePermission('store_catalog.view')
  listVariants(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('productId', new ParseUUIDPipe({ version: '4' })) productId: string,
    @Req() request: Request,
  ) {
    return this.catalogConfigService.listVariants(
      user,
      storeId,
      productId,
      getAuditContext(request),
    );
  }

  @Post(':productId/variants')
  @RequireStorePermission('store_catalog.manage')
  createVariant(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('productId', new ParseUUIDPipe({ version: '4' })) productId: string,
    @Body() dto: CreateProductVariantDto,
    @Req() request: Request,
  ) {
    return this.catalogConfigService.createVariant(
      user,
      storeId,
      productId,
      dto,
      getAuditContext(request),
    );
  }

  @Patch(':productId/variants/:variantId')
  @RequireStorePermission('store_catalog.manage')
  updateVariant(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('productId', new ParseUUIDPipe({ version: '4' })) productId: string,
    @Param('variantId', new ParseUUIDPipe({ version: '4' })) variantId: string,
    @Body() dto: UpdateProductVariantDto,
    @Req() request: Request,
  ) {
    return this.catalogConfigService.updateVariant(
      user,
      storeId,
      productId,
      variantId,
      dto,
      getAuditContext(request),
    );
  }

  @Delete(':productId/variants/:variantId')
  @RequireStorePermission('store_catalog.manage')
  deleteVariant(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('productId', new ParseUUIDPipe({ version: '4' })) productId: string,
    @Param('variantId', new ParseUUIDPipe({ version: '4' })) variantId: string,
    @Req() request: Request,
  ) {
    return this.catalogConfigService.deleteVariant(
      user,
      storeId,
      productId,
      variantId,
      getAuditContext(request),
    );
  }

  // -------------------- Ingredientes do produto --------------------

  @Get(':productId/ingredients')
  @RequireStorePermission('store_catalog.view')
  listProductIngredients(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('productId', new ParseUUIDPipe({ version: '4' })) productId: string,
    @Req() request: Request,
  ) {
    return this.catalogConfigService.listProductIngredients(
      user,
      storeId,
      productId,
      getAuditContext(request),
    );
  }

  @Post(':productId/ingredients')
  @RequireStorePermission('store_catalog.manage')
  addProductIngredient(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('productId', new ParseUUIDPipe({ version: '4' })) productId: string,
    @Body() dto: AddProductIngredientDto,
    @Req() request: Request,
  ) {
    return this.catalogConfigService.addProductIngredient(
      user,
      storeId,
      productId,
      dto,
      getAuditContext(request),
    );
  }

  @Patch(':productId/ingredients/:linkId')
  @RequireStorePermission('store_catalog.manage')
  updateProductIngredient(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('productId', new ParseUUIDPipe({ version: '4' })) productId: string,
    @Param('linkId', new ParseUUIDPipe({ version: '4' })) linkId: string,
    @Body() dto: UpdateProductIngredientDto,
    @Req() request: Request,
  ) {
    return this.catalogConfigService.updateProductIngredient(
      user,
      storeId,
      productId,
      linkId,
      dto,
      getAuditContext(request),
    );
  }

  @Delete(':productId/ingredients/:linkId')
  @RequireStorePermission('store_catalog.manage')
  removeProductIngredient(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('productId', new ParseUUIDPipe({ version: '4' })) productId: string,
    @Param('linkId', new ParseUUIDPipe({ version: '4' })) linkId: string,
    @Req() request: Request,
  ) {
    return this.catalogConfigService.removeProductIngredient(
      user,
      storeId,
      productId,
      linkId,
      getAuditContext(request),
    );
  }

  // -------------------- Grupos de personalização do produto --------------------

  @Get(':productId/customization-groups')
  @RequireStorePermission('store_catalog.view')
  listProductCustomizationGroups(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('productId', new ParseUUIDPipe({ version: '4' })) productId: string,
    @Req() request: Request,
  ) {
    return this.catalogConfigService.listProductCustomizationGroups(
      user,
      storeId,
      productId,
      getAuditContext(request),
    );
  }

  @Post(':productId/customization-groups')
  @RequireStorePermission('store_catalog.manage')
  attachCustomizationGroup(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('productId', new ParseUUIDPipe({ version: '4' })) productId: string,
    @Body() dto: AttachCustomizationGroupDto,
    @Req() request: Request,
  ) {
    return this.catalogConfigService.attachCustomizationGroup(
      user,
      storeId,
      productId,
      dto,
      getAuditContext(request),
    );
  }

  @Patch(':productId/customization-groups/:attachmentId')
  @RequireStorePermission('store_catalog.manage')
  updateProductCustomizationGroup(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('productId', new ParseUUIDPipe({ version: '4' })) productId: string,
    @Param('attachmentId', new ParseUUIDPipe({ version: '4' })) attachmentId: string,
    @Body() dto: UpdateProductCustomizationGroupDto,
    @Req() request: Request,
  ) {
    return this.catalogConfigService.updateProductCustomizationGroup(
      user,
      storeId,
      productId,
      attachmentId,
      dto,
      getAuditContext(request),
    );
  }

  @Delete(':productId/customization-groups/:attachmentId')
  @RequireStorePermission('store_catalog.manage')
  detachCustomizationGroup(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('productId', new ParseUUIDPipe({ version: '4' })) productId: string,
    @Param('attachmentId', new ParseUUIDPipe({ version: '4' })) attachmentId: string,
    @Req() request: Request,
  ) {
    return this.catalogConfigService.detachCustomizationGroup(
      user,
      storeId,
      productId,
      attachmentId,
      getAuditContext(request),
    );
  }

  // -------------------- Limites por tamanho --------------------

  @Get(':productId/customization-limits')
  @RequireStorePermission('store_catalog.view')
  listSizeLimits(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('productId', new ParseUUIDPipe({ version: '4' })) productId: string,
    @Req() request: Request,
  ) {
    return this.catalogConfigService.listSizeLimits(
      user,
      storeId,
      productId,
      getAuditContext(request),
    );
  }

  @Put(':productId/sizes/:sizeId/customization-limits/:groupId')
  @RequireStorePermission('store_catalog.manage')
  upsertSizeLimit(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('productId', new ParseUUIDPipe({ version: '4' })) productId: string,
    @Param('sizeId', new ParseUUIDPipe({ version: '4' })) sizeId: string,
    @Param('groupId', new ParseUUIDPipe({ version: '4' })) groupId: string,
    @Body() dto: UpsertSizeCustomizationLimitDto,
    @Req() request: Request,
  ) {
    return this.catalogConfigService.upsertSizeLimit(
      user,
      storeId,
      productId,
      sizeId,
      groupId,
      dto,
      getAuditContext(request),
    );
  }

  @Delete(':productId/sizes/:sizeId/customization-limits/:groupId')
  @RequireStorePermission('store_catalog.manage')
  deleteSizeLimit(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('productId', new ParseUUIDPipe({ version: '4' })) productId: string,
    @Param('sizeId', new ParseUUIDPipe({ version: '4' })) sizeId: string,
    @Param('groupId', new ParseUUIDPipe({ version: '4' })) groupId: string,
    @Req() request: Request,
  ) {
    return this.catalogConfigService.deleteSizeLimit(
      user,
      storeId,
      productId,
      sizeId,
      groupId,
      getAuditContext(request),
    );
  }
}
