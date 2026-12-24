import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import { Request } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequireStorePermission } from '../../common/decorators/require-store-permission.decorator';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { getAuditContext } from '../../common/utils/request.util';
import { CatalogConfigService } from './catalog-config.service';
import { CatalogService } from './catalog.service';
import {
  CreateProductCategoryDto,
  UpdateProductCategoryDto,
} from './dto/category.dto';
import {
  CreateCustomizationGroupDto,
  CreateCustomizationOptionDto,
  CreateCustomizationStepDto,
  UpdateCustomizationGroupDto,
  UpdateCustomizationOptionDto,
  UpdateCustomizationStepDto,
} from './dto/customization.dto';
import {
  CreateIngredientDto,
  CreateIngredientVariantDto,
  ImportReferenceIngredientsDto,
  UpdateIngredientAvailabilityDto,
  UpdateIngredientDto,
  UpdateIngredientVariantDto,
} from './dto/ingredient.dto';

@Controller('stores/:storeId/catalog')
export class CatalogStoreController {
  constructor(
    private readonly catalogService: CatalogService,
    private readonly catalogConfigService: CatalogConfigService,
  ) {}

  // -------------------- Categorias de produtos --------------------

  @Get('categories')
  @RequireStorePermission('store_catalog.view')
  listCategories(@Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string) {
    return this.catalogService.listProductCategories(storeId);
  }

  @Get('categories/:categoryId')
  @RequireStorePermission('store_catalog.view')
  getCategory(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('categoryId', new ParseUUIDPipe({ version: '4' })) categoryId: string,
    @Req() request: Request,
  ) {
    return this.catalogService.getProductCategory(
      user,
      storeId,
      categoryId,
      getAuditContext(request),
    );
  }

  @Post('categories')
  @RequireStorePermission('store_catalog.manage')
  createCategory(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Body() dto: CreateProductCategoryDto,
    @Req() request: Request,
  ) {
    return this.catalogService.createProductCategory(
      user,
      storeId,
      dto,
      getAuditContext(request),
    );
  }

  @Patch('categories/:categoryId')
  @RequireStorePermission('store_catalog.manage')
  updateCategory(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('categoryId', new ParseUUIDPipe({ version: '4' })) categoryId: string,
    @Body() dto: UpdateProductCategoryDto,
    @Req() request: Request,
  ) {
    return this.catalogService.updateProductCategory(
      user,
      storeId,
      categoryId,
      dto,
      getAuditContext(request),
    );
  }

  @Delete('categories/:categoryId')
  @RequireStorePermission('store_catalog.manage')
  deleteCategory(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('categoryId', new ParseUUIDPipe({ version: '4' })) categoryId: string,
    @Req() request: Request,
  ) {
    return this.catalogService.deleteProductCategory(
      user,
      storeId,
      categoryId,
      getAuditContext(request),
    );
  }

  // -------------------- Ingredientes --------------------

  @Get('ingredients')
  @RequireStorePermission('store_catalog.view')
  listIngredients(@Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string) {
    return this.catalogService.listIngredients(storeId);
  }

  @Get('ingredients/:ingredientId')
  @RequireStorePermission('store_catalog.view')
  getIngredient(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('ingredientId', new ParseUUIDPipe({ version: '4' })) ingredientId: string,
    @Req() request: Request,
  ) {
    return this.catalogService.getIngredient(
      user,
      storeId,
      ingredientId,
      getAuditContext(request),
    );
  }

  @Post('ingredients')
  @RequireStorePermission('store_ingredients.manage')
  createIngredient(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Body() dto: CreateIngredientDto,
    @Req() request: Request,
  ) {
    return this.catalogService.createIngredient(
      user,
      storeId,
      dto,
      getAuditContext(request),
    );
  }

  @Post('ingredients/import-reference')
  @HttpCode(HttpStatus.OK)
  @RequireStorePermission('store_ingredients.manage')
  importReferenceIngredients(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Body() dto: ImportReferenceIngredientsDto,
    @Req() request: Request,
  ) {
    return this.catalogService.importReferenceIngredients(
      user,
      storeId,
      dto,
      getAuditContext(request),
    );
  }

  @Patch('ingredients/:ingredientId')
  @RequireStorePermission('store_ingredients.manage')
  updateIngredient(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('ingredientId', new ParseUUIDPipe({ version: '4' })) ingredientId: string,
    @Body() dto: UpdateIngredientDto,
    @Req() request: Request,
  ) {
    return this.catalogService.updateIngredient(
      user,
      storeId,
      ingredientId,
      dto,
      getAuditContext(request),
    );
  }

  @Patch('ingredients/:ingredientId/availability')
  @RequireStorePermission('store_ingredients.manage')
  updateIngredientAvailability(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('ingredientId', new ParseUUIDPipe({ version: '4' })) ingredientId: string,
    @Body() dto: UpdateIngredientAvailabilityDto,
    @Req() request: Request,
  ) {
    return this.catalogService.updateIngredientAvailability(
      user,
      storeId,
      ingredientId,
      dto.isAvailable,
      getAuditContext(request),
    );
  }

  @Delete('ingredients/:ingredientId')
  @RequireStorePermission('store_ingredients.manage')
  deleteIngredient(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('ingredientId', new ParseUUIDPipe({ version: '4' })) ingredientId: string,
    @Req() request: Request,
  ) {
    return this.catalogService.deleteIngredient(
      user,
      storeId,
      ingredientId,
      getAuditContext(request),
    );
  }

  // -------------------- Variantes de ingredientes --------------------

  @Post('ingredients/:ingredientId/variants')
  @RequireStorePermission('store_ingredients.manage')
  createIngredientVariant(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('ingredientId', new ParseUUIDPipe({ version: '4' })) ingredientId: string,
    @Body() dto: CreateIngredientVariantDto,
    @Req() request: Request,
  ) {
    return this.catalogService.createIngredientVariant(
      user,
      storeId,
      ingredientId,
      dto,
      getAuditContext(request),
    );
  }

  @Patch('ingredients/:ingredientId/variants/:variantId')
  @RequireStorePermission('store_ingredients.manage')
  updateIngredientVariant(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('ingredientId', new ParseUUIDPipe({ version: '4' })) ingredientId: string,
    @Param('variantId', new ParseUUIDPipe({ version: '4' })) variantId: string,
    @Body() dto: UpdateIngredientVariantDto,
    @Req() request: Request,
  ) {
    return this.catalogService.updateIngredientVariant(
      user,
      storeId,
      ingredientId,
      variantId,
      dto,
      getAuditContext(request),
    );
  }

  @Delete('ingredients/:ingredientId/variants/:variantId')
  @RequireStorePermission('store_ingredients.manage')
  deleteIngredientVariant(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('ingredientId', new ParseUUIDPipe({ version: '4' })) ingredientId: string,
    @Param('variantId', new ParseUUIDPipe({ version: '4' })) variantId: string,
    @Req() request: Request,
  ) {
    return this.catalogService.deleteIngredientVariant(
      user,
      storeId,
      ingredientId,
      variantId,
      getAuditContext(request),
    );
  }

  // -------------------- Etapas de personalização --------------------

  @Get('customization-steps')
  @RequireStorePermission('store_catalog.view')
  listSteps(@Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string) {
    return this.catalogConfigService.listSteps(storeId);
  }

  @Post('customization-steps')
  @RequireStorePermission('store_catalog.manage')
  createStep(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Body() dto: CreateCustomizationStepDto,
    @Req() request: Request,
  ) {
    return this.catalogConfigService.createStep(user, storeId, dto, getAuditContext(request));
  }

  @Patch('customization-steps/:stepId')
  @RequireStorePermission('store_catalog.manage')
  updateStep(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('stepId', new ParseUUIDPipe({ version: '4' })) stepId: string,
    @Body() dto: UpdateCustomizationStepDto,
    @Req() request: Request,
  ) {
    return this.catalogConfigService.updateStep(
      user,
      storeId,
      stepId,
      dto,
      getAuditContext(request),
    );
  }

  @Delete('customization-steps/:stepId')
  @RequireStorePermission('store_catalog.manage')
  deleteStep(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('stepId', new ParseUUIDPipe({ version: '4' })) stepId: string,
    @Req() request: Request,
  ) {
    return this.catalogConfigService.deleteStep(
      user,
      storeId,
      stepId,
      getAuditContext(request),
    );
  }

  // -------------------- Grupos e opções de personalização --------------------

  @Get('customization-groups')
  @RequireStorePermission('store_catalog.view')
  listGroups(@Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string) {
    return this.catalogConfigService.listGroups(storeId);
  }

  @Post('customization-groups')
  @RequireStorePermission('store_catalog.manage')
  createGroup(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Body() dto: CreateCustomizationGroupDto,
    @Req() request: Request,
  ) {
    return this.catalogConfigService.createGroup(user, storeId, dto, getAuditContext(request));
  }

  @Patch('customization-groups/:groupId')
  @RequireStorePermission('store_catalog.manage')
  updateGroup(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('groupId', new ParseUUIDPipe({ version: '4' })) groupId: string,
    @Body() dto: UpdateCustomizationGroupDto,
    @Req() request: Request,
  ) {
    return this.catalogConfigService.updateGroup(
      user,
      storeId,
      groupId,
      dto,
      getAuditContext(request),
    );
  }

  @Delete('customization-groups/:groupId')
  @RequireStorePermission('store_catalog.manage')
  deleteGroup(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('groupId', new ParseUUIDPipe({ version: '4' })) groupId: string,
    @Req() request: Request,
  ) {
    return this.catalogConfigService.deleteGroup(
      user,
      storeId,
      groupId,
      getAuditContext(request),
    );
  }

  @Get('customization-groups/:groupId/options')
  @RequireStorePermission('store_catalog.view')
  listOptions(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('groupId', new ParseUUIDPipe({ version: '4' })) groupId: string,
    @Req() request: Request,
  ) {
    return this.catalogConfigService.listOptions(
      user,
      storeId,
      groupId,
      getAuditContext(request),
    );
  }

  @Post('customization-groups/:groupId/options')
  @RequireStorePermission('store_catalog.manage')
  createOption(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('groupId', new ParseUUIDPipe({ version: '4' })) groupId: string,
    @Body() dto: CreateCustomizationOptionDto,
    @Req() request: Request,
  ) {
    return this.catalogConfigService.createOption(
      user,
      storeId,
      groupId,
      dto,
      getAuditContext(request),
    );
  }

  @Patch('customization-groups/:groupId/options/:optionId')
  @RequireStorePermission('store_catalog.manage')
  updateOption(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('groupId', new ParseUUIDPipe({ version: '4' })) groupId: string,
    @Param('optionId', new ParseUUIDPipe({ version: '4' })) optionId: string,
    @Body() dto: UpdateCustomizationOptionDto,
    @Req() request: Request,
  ) {
    return this.catalogConfigService.updateOption(
      user,
      storeId,
      groupId,
      optionId,
      dto,
      getAuditContext(request),
    );
  }

  @Delete('customization-groups/:groupId/options/:optionId')
  @RequireStorePermission('store_catalog.manage')
  deleteOption(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('groupId', new ParseUUIDPipe({ version: '4' })) groupId: string,
    @Param('optionId', new ParseUUIDPipe({ version: '4' })) optionId: string,
    @Req() request: Request,
  ) {
    return this.catalogConfigService.deleteOption(
      user,
      storeId,
      groupId,
      optionId,
      getAuditContext(request),
    );
  }
}
