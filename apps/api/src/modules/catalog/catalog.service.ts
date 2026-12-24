import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { StoreAccessService, AccessAuditContext } from '../access-control/store-access.service';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import {
  CATALOG_REFERENCE_CATEGORIES_DATA,
  CATALOG_REFERENCE_INGREDIENTS_DATA,
  CATALOG_REFERENCE_PRODUCT_TEMPLATES_DATA,
  CATALOG_REFERENCE_SIZES_DATA,
} from './catalog-reference.data';
import {
  CreateProductCategoryDto,
  UpdateProductCategoryDto,
} from './dto/category.dto';
import {
  CreateIngredientDto,
  CreateIngredientVariantDto,
  ImportReferenceIngredientsDto,
  UpdateIngredientDto,
  UpdateIngredientVariantDto,
} from './dto/ingredient.dto';

function cents(value: bigint | number | null | undefined): number {
  return value === null || value === undefined ? 0 : Number(value);
}

function normalizeAllergens(allergens: string[] | undefined): string[] | undefined {
  if (allergens === undefined) return undefined;
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of allergens) {
    const value = raw.trim();
    if (!value) continue;
    const key = value.toLocaleLowerCase('pt-BR');
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(value);
  }
  return result;
}

const INGREDIENT_CATEGORY_SELECT = {
  id: true,
  slug: true,
  name: true,
} satisfies Prisma.ingredient_categoriesSelect;

const INGREDIENT_INCLUDE = {
  ingredient_categories: { select: INGREDIENT_CATEGORY_SELECT },
  ingredient_variants: { orderBy: [{ sort_order: 'asc' as const }, { name: 'asc' as const }] },
} satisfies Prisma.ingredientsInclude;

type IngredientWithRelations = Prisma.ingredientsGetPayload<{
  include: typeof INGREDIENT_INCLUDE;
}>;

type IngredientVariantRecord = IngredientWithRelations['ingredient_variants'][number];

@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly storeAccess: StoreAccessService,
  ) {}

  // -------------------- Catálogo de referência (manifesto + variantes) --------------------

  getReferenceCatalog() {
    const totalVariants = CATALOG_REFERENCE_INGREDIENTS_DATA.reduce(
      (sum, item) => sum + item.variants.length,
      0,
    );
    return {
      source: 'manifesto.json + variantes.json do pacote de texturas',
      disclaimer:
        'Itens de referência de catálogo. Não indicam disponibilidade, preço ou parceria com marcas em nenhuma loja. Cada loja ativa, define alergênicos conforme sua própria ficha técnica e precifica seus itens.',
      totals: {
        ingredients: CATALOG_REFERENCE_INGREDIENTS_DATA.length,
        variants: totalVariants,
        categories: CATALOG_REFERENCE_CATEGORIES_DATA.length,
        productTemplates: CATALOG_REFERENCE_PRODUCT_TEMPLATES_DATA.length,
      },
      categories: CATALOG_REFERENCE_CATEGORIES_DATA.map((category) => ({
        slug: category.slug,
        name: category.name,
        description: category.description,
        sortOrder: category.sortOrder,
      })),
      ingredients: CATALOG_REFERENCE_INGREDIENTS_DATA.map((item) => ({
        slug: item.slug,
        name: item.name,
        categorySlug: item.categorySlug,
        textureFile: item.textureFile,
        variants: item.variants.map((variant) => ({
          key: variant.key,
          name: variant.name,
          file: variant.file,
        })),
      })),
      productTemplates: CATALOG_REFERENCE_PRODUCT_TEMPLATES_DATA.map((template) => ({
        ...template,
      })),
      suggestedSizes: CATALOG_REFERENCE_SIZES_DATA.map((size) => ({ ...size })),
    };
  }

  async listIngredientCategories() {
    const categories = await this.prisma.ingredient_categories.findMany({
      where: { is_active: true },
      orderBy: [{ sort_order: 'asc' }, { name: 'asc' }],
    });
    return {
      items: categories.map((category) => ({
        id: category.id,
        slug: category.slug,
        name: category.name,
        description: category.description,
        sortOrder: category.sort_order,
        isActive: category.is_active,
      })),
    };
  }

  // -------------------- Catálogo público da loja --------------------

  async getPublicStoreCatalog(slug: string) {
    const normalizedSlug = slug.trim().toLowerCase();
    const store = await this.prisma.stores.findFirst({
      where: {
        slug: normalizedSlug,
        status: 'approved',
        is_enabled: true,
        deleted_at: null,
      },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        logo_url: true,
        cover_url: true,
      },
    });
    if (!store) throw new NotFoundException('Loja não encontrada.');

    const [categories, products] = await Promise.all([
      this.prisma.product_categories.findMany({
        where: { store_id: store.id, deleted_at: null, is_active: true },
        orderBy: [{ sort_order: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.products.findMany({
        where: {
          store_id: store.id,
          deleted_at: null,
          is_active: true,
          is_available: true,
          OR: [
            { category_id: null },
            { product_categories: { is_active: true, deleted_at: null } },
          ],
        },
        orderBy: [{ sort_order: 'asc' }, { name: 'asc' }],
        include: {
          product_sizes: {
            where: { is_active: true },
            orderBy: [{ sort_order: 'asc' }, { volume_ml: 'asc' }],
            include: {
              product_size_customization_limits: {
                where: { is_available: true },
              },
            },
          },
          product_variants: {
            where: { is_active: true },
            orderBy: [{ sort_order: 'asc' }, { name: 'asc' }],
          },
          product_ingredients: {
            where: {
              is_available: true,
              ingredients: { deleted_at: null, is_active: true, is_available: true },
            },
            orderBy: [{ sort_order: 'asc' }, { created_at: 'asc' }],
            include: {
              ingredients: {
                include: {
                  ingredient_categories: { select: INGREDIENT_CATEGORY_SELECT },
                  ingredient_variants: {
                    where: { is_active: true, is_available: true },
                    orderBy: [{ sort_order: 'asc' }, { name: 'asc' }],
                  },
                },
              },
            },
          },
          product_customization_groups: {
            where: {
              is_active: true,
              customization_groups: {
                is_active: true,
                customization_steps: { is_active: true },
              },
            },
            orderBy: [{ sort_order: 'asc' }, { created_at: 'asc' }],
            include: {
              customization_groups: {
                include: {
                  customization_steps: { select: { id: true, name: true, sort_order: true } },
                  customization_options: {
                    where: { is_active: true },
                    orderBy: [{ sort_order: 'asc' }, { name: 'asc' }],
                  },
                },
              },
            },
          },
        },
      }),
    ]);

    const productCategoryIds = new Set(categories.map((category) => category.id));
    const mappedProducts = products
      .filter((product) => product.category_id === null || productCategoryIds.has(product.category_id))
      .map((product) => {
        const sizes = product.product_sizes.map((size) => {
          return {
            id: size.id,
            name: size.name,
            volumeMl: size.volume_ml,
            priceCents: cents(size.price_cents),
            compareAtPriceCents:
              size.compare_at_price_cents === null ? null : cents(size.compare_at_price_cents),
            isDefault: size.is_default,
            sortOrder: size.sort_order,
          };
        });

        const variants = product.product_variants.map((variant) => ({
          id: variant.id,
          name: variant.name,
          sku: variant.sku,
          priceDeltaCents: cents(variant.price_delta_cents),
          sortOrder: variant.sort_order,
        }));

        const ingredients = product.product_ingredients.map((link) => ({
          ingredientId: link.ingredient_id,
          name: link.ingredients.name,
          slug: link.ingredients.slug,
          category: {
            id: link.ingredients.ingredient_categories.id,
            slug: link.ingredients.ingredient_categories.slug,
            name: link.ingredients.ingredient_categories.name,
          },
          allergens: link.ingredients.allergens,
          isDefault: link.is_default,
          extraPriceCents: cents(link.extra_price_cents),
          maxQuantity: link.max_quantity,
          sortOrder: link.sort_order,
          variants: link.ingredients.ingredient_variants.map((variant) => ({
            id: variant.id,
            key: variant.variant_key,
            name: variant.name,
            priceDeltaCents: cents(variant.price_delta_cents),
            textureFile: variant.texture_file,
            sortOrder: variant.sort_order,
          })),
        }));

        const customizationGroups = product.product_customization_groups.map((attachment) => {
          const group = attachment.customization_groups;
          return {
            id: group.id,
            name: group.name,
            slug: group.slug,
            description: group.description,
            step: {
              id: group.customization_steps.id,
              name: group.customization_steps.name,
              sortOrder: group.customization_steps.sort_order,
            },
            selectionType: group.selection_type,
            minSelections: group.min_selections,
            maxSelections: group.max_selections,
            isRequired: group.is_required,
            allowQuantity: group.allow_quantity,
            minQuantityPerOption: group.min_quantity_per_option,
            maxQuantityPerOption: group.max_quantity_per_option,
            sortOrder: attachment.sort_order,
            options: group.customization_options.map((option) => ({
              id: option.id,
              ingredientId: option.ingredient_id,
              name: option.name,
              description: option.description,
              imageUrl: option.image_url,
              priceDeltaCents: cents(option.price_delta_cents),
              portionMl: option.portion_ml,
              maxQuantity: option.max_quantity,
              isDefault: option.is_default,
              sortOrder: option.sort_order,
            })),
          };
        });

        const activeSizeIds = new Set(sizes.map((size) => size.id));
        const attachedGroupIds = new Set(customizationGroups.map((group) => group.id));
        const sizeCustomizationLimits = product.product_sizes
          .flatMap((size) => size.product_size_customization_limits)
          .filter((limit) => activeSizeIds.has(limit.product_size_id))
          .filter((limit) => attachedGroupIds.has(limit.customization_group_id))
          .map((limit) => ({
            id: limit.id,
            productSizeId: limit.product_size_id,
            customizationGroupId: limit.customization_group_id,
            minSelections: limit.min_selections,
            maxSelections: limit.max_selections,
          }));

        return {
          id: product.id,
          categoryId: product.category_id,
          name: product.name,
          slug: product.slug,
          description: product.description,
          productKind: product.product_kind,
          strawPolicy: product.straw_policy,
          mixStyle: product.mix_style,
          basePriceCents: cents(product.base_price_cents),
          requiresCustomizer: product.requires_customizer,
          sortOrder: product.sort_order,
          sizes,
          variants,
          ingredients,
          customizationGroups,
          sizeCustomizationLimits,
        };
      });

    return {
      store: {
        id: store.id,
        name: store.name,
        slug: store.slug,
        description: store.description,
        logoUrl: store.logo_url,
        coverUrl: store.cover_url,
      },
      categories: categories.map((category) => ({
        id: category.id,
        name: category.name,
        slug: category.slug,
        description: category.description,
        imageUrl: category.image_url,
        sortOrder: category.sort_order,
      })),
      products: mappedProducts,
    };
  }

  // -------------------- Categorias de produtos da loja --------------------

  async listProductCategories(storeId: string) {
    const categories = await this.prisma.product_categories.findMany({
      where: { store_id: storeId, deleted_at: null },
      orderBy: [{ sort_order: 'asc' }, { name: 'asc' }],
    });
    return { items: categories.map((category) => this.mapCategory(category)) };
  }

  async getProductCategory(
    user: AuthenticatedUser,
    storeId: string,
    categoryId: string,
    context: AccessAuditContext,
  ) {
    const category = await this.findCategory(user, storeId, categoryId, 'store_catalog.view', context);
    return this.mapCategory(category);
  }

  async createProductCategory(
    user: AuthenticatedUser,
    storeId: string,
    dto: CreateProductCategoryDto,
    context: AccessAuditContext,
  ) {
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const category = await tx.product_categories.create({
          data: {
            store_id: storeId,
            name: dto.name.trim(),
            slug: dto.slug,
            description: dto.description?.trim() || null,
            image_url: dto.imageUrl ?? null,
            sort_order: dto.sortOrder ?? 0,
            is_active: dto.isActive ?? true,
          },
        });
        await this.auditService.log({
          client: tx,
          actorUserId: user.id,
          storeId,
          action: 'store.product_category_created',
          entityType: 'product_category',
          entityId: category.id,
          ipAddress: context.ip ?? null,
          userAgent: context.userAgent ?? null,
          afterData: {
            name: category.name,
            slug: category.slug,
            sortOrder: category.sort_order,
            isActive: category.is_active,
          },
        });
        return category;
      });
      return this.mapCategory(created);
    } catch (error) {
      this.rethrowPrismaError(error, 'Já existe uma categoria de produto com este slug nesta loja.');
    }
  }

  async updateProductCategory(
    user: AuthenticatedUser,
    storeId: string,
    categoryId: string,
    dto: UpdateProductCategoryDto,
    context: AccessAuditContext,
  ) {
    const category = await this.findCategory(user, storeId, categoryId, 'store_catalog.manage', context);
    const data: Prisma.product_categoriesUncheckedUpdateInput = {};
    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};

    if (dto.name !== undefined) {
      data.name = dto.name.trim();
      before.name = category.name;
      after.name = data.name;
    }
    if (dto.description !== undefined) {
      data.description = dto.description.trim() || null;
      before.description = category.description;
      after.description = data.description;
    }
    if (dto.imageUrl !== undefined) {
      data.image_url = dto.imageUrl;
      before.imageUrl = category.image_url;
      after.imageUrl = data.image_url;
    }
    if (dto.sortOrder !== undefined) {
      data.sort_order = dto.sortOrder;
      before.sortOrder = category.sort_order;
      after.sortOrder = dto.sortOrder;
    }
    if (dto.isActive !== undefined) {
      data.is_active = dto.isActive;
      before.isActive = category.is_active;
      after.isActive = dto.isActive;
    }
    if (Object.keys(data).length === 0) {
      throw new BadRequestException('Informe ao menos um campo para atualizar.');
    }

    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        const result = await tx.product_categories.update({ where: { id: category.id }, data });
        await this.auditService.log({
          client: tx,
          actorUserId: user.id,
          storeId,
          action: 'store.product_category_updated',
          entityType: 'product_category',
          entityId: category.id,
          ipAddress: context.ip ?? null,
          userAgent: context.userAgent ?? null,
          beforeData: before,
          afterData: after,
        });
        return result;
      });
      return this.mapCategory(updated);
    } catch (error) {
      this.rethrowPrismaError(error, 'Já existe uma categoria de produto com este slug nesta loja.');
    }
  }

  async deleteProductCategory(
    user: AuthenticatedUser,
    storeId: string,
    categoryId: string,
    context: AccessAuditContext,
  ) {
    const category = await this.findCategory(
      user,
      storeId,
      categoryId,
      'store_catalog.manage',
      context,
    );
    const productsCount = await this.prisma.products.count({
      where: { store_id: storeId, category_id: category.id, deleted_at: null },
    });
    if (productsCount > 0) {
      throw new ConflictException(
        'Categoria em uso por produtos da loja. Reorganize os produtos antes de excluí-la.',
      );
    }
    const deletedAt = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.product_categories.update({
        where: { id: category.id },
        data: { deleted_at: deletedAt, is_active: false },
      });
      await this.auditService.log({
        client: tx,
        actorUserId: user.id,
        storeId,
        action: 'store.product_category_deleted',
        entityType: 'product_category',
        entityId: category.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        beforeData: { name: category.name, slug: category.slug, isActive: category.is_active },
        afterData: { deletedAt: deletedAt.toISOString() },
      });
    });
    return { id: category.id, deleted: true };
  }

  // -------------------- Ingredientes da loja --------------------

  async listIngredients(storeId: string) {
    const ingredients = await this.prisma.ingredients.findMany({
      where: { store_id: storeId, deleted_at: null },
      orderBy: [{ sort_order: 'asc' }, { name: 'asc' }],
      include: INGREDIENT_INCLUDE,
    });
    return { items: ingredients.map((ingredient) => this.mapIngredient(ingredient)) };
  }

  async getIngredient(
    user: AuthenticatedUser,
    storeId: string,
    ingredientId: string,
    context: AccessAuditContext,
  ) {
    const ingredient = await this.findIngredient(
      user,
      storeId,
      ingredientId,
      'store_catalog.view',
      context,
    );
    return this.mapIngredient(ingredient);
  }

  async createIngredient(
    user: AuthenticatedUser,
    storeId: string,
    dto: CreateIngredientDto,
    context: AccessAuditContext,
  ) {
    await this.assertIngredientCategoryExists(dto.categoryId);
    const existing = await this.prisma.ingredients.findFirst({
      where: { store_id: storeId, slug: dto.slug, deleted_at: null },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('Já existe um ingrediente com este slug nesta loja.');
    }

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const ingredient = await tx.ingredients.create({
          data: {
            store_id: storeId,
            category_id: dto.categoryId,
            name: dto.name.trim(),
            slug: dto.slug,
            description: dto.description?.trim() || null,
            image_url: dto.imageUrl ?? null,
            allergens: normalizeAllergens(dto.allergens) ?? [],
            is_active: dto.isActive ?? true,
            is_available: dto.isAvailable ?? true,
            sort_order: dto.sortOrder ?? 0,
          },
          include: INGREDIENT_INCLUDE,
        });
        await this.auditService.log({
          client: tx,
          actorUserId: user.id,
          storeId,
          action: 'store.ingredient_created',
          entityType: 'ingredient',
          entityId: ingredient.id,
          ipAddress: context.ip ?? null,
          userAgent: context.userAgent ?? null,
          afterData: {
            name: ingredient.name,
            slug: ingredient.slug,
            categoryId: ingredient.category_id,
            allergens: ingredient.allergens,
            isActive: ingredient.is_active,
            isAvailable: ingredient.is_available,
          },
        });
        return ingredient;
      });
      return this.mapIngredient(created);
    } catch (error) {
      this.rethrowPrismaError(error, 'Já existe um ingrediente com este slug nesta loja.');
    }
  }

  async updateIngredient(
    user: AuthenticatedUser,
    storeId: string,
    ingredientId: string,
    dto: UpdateIngredientDto,
    context: AccessAuditContext,
  ) {
    const ingredient = await this.findIngredient(
      user,
      storeId,
      ingredientId,
      'store_ingredients.manage',
      context,
    );
    if (dto.categoryId !== undefined) {
      await this.assertIngredientCategoryExists(dto.categoryId);
    }

    const data: Prisma.ingredientsUncheckedUpdateInput = {};
    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};

    if (dto.name !== undefined) {
      data.name = dto.name.trim();
      before.name = ingredient.name;
      after.name = data.name;
    }
    if (dto.description !== undefined) {
      data.description = dto.description.trim() || null;
      before.description = ingredient.description;
      after.description = data.description;
    }
    if (dto.imageUrl !== undefined) {
      data.image_url = dto.imageUrl;
      before.imageUrl = ingredient.image_url;
      after.imageUrl = dto.imageUrl;
    }
    if (dto.categoryId !== undefined) {
      data.category_id = dto.categoryId;
      before.categoryId = ingredient.category_id;
      after.categoryId = dto.categoryId;
    }
    if (dto.allergens !== undefined) {
      const allergens = normalizeAllergens(dto.allergens) ?? [];
      data.allergens = allergens;
      before.allergens = ingredient.allergens;
      after.allergens = allergens;
    }
    if (dto.isActive !== undefined) {
      data.is_active = dto.isActive;
      before.isActive = ingredient.is_active;
      after.isActive = dto.isActive;
    }
    if (dto.isAvailable !== undefined) {
      data.is_available = dto.isAvailable;
      before.isAvailable = ingredient.is_available;
      after.isAvailable = dto.isAvailable;
    }
    if (dto.sortOrder !== undefined) {
      data.sort_order = dto.sortOrder;
      before.sortOrder = ingredient.sort_order;
      after.sortOrder = dto.sortOrder;
    }
    if (Object.keys(data).length === 0) {
      throw new BadRequestException('Informe ao menos um campo para atualizar.');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.ingredients.update({
        where: { id: ingredient.id },
        data,
        include: INGREDIENT_INCLUDE,
      });
      await this.auditService.log({
        client: tx,
        actorUserId: user.id,
        storeId,
        action: 'store.ingredient_updated',
        entityType: 'ingredient',
        entityId: ingredient.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        beforeData: before,
        afterData: after,
      });
      return result;
    });
    return this.mapIngredient(updated);
  }

  async updateIngredientAvailability(
    user: AuthenticatedUser,
    storeId: string,
    ingredientId: string,
    isAvailable: boolean,
    context: AccessAuditContext,
  ) {
    const ingredient = await this.findIngredient(
      user,
      storeId,
      ingredientId,
      'store_ingredients.manage',
      context,
    );
    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.ingredients.update({
        where: { id: ingredient.id },
        data: { is_available: isAvailable },
        include: INGREDIENT_INCLUDE,
      });
      await this.auditService.log({
        client: tx,
        actorUserId: user.id,
        storeId,
        action: 'store.ingredient_availability_updated',
        entityType: 'ingredient',
        entityId: ingredient.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        beforeData: { isAvailable: ingredient.is_available },
        afterData: { isAvailable },
      });
      return result;
    });
    return this.mapIngredient(updated);
  }

  async deleteIngredient(
    user: AuthenticatedUser,
    storeId: string,
    ingredientId: string,
    context: AccessAuditContext,
  ) {
    const ingredient = await this.findIngredient(
      user,
      storeId,
      ingredientId,
      'store_ingredients.manage',
      context,
    );
    const deletedAt = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.ingredient_variants.updateMany({
        where: { ingredient_id: ingredient.id, store_id: storeId },
        data: { is_active: false, is_available: false },
      });
      await tx.ingredients.update({
        where: { id: ingredient.id },
        data: { deleted_at: deletedAt, is_active: false, is_available: false },
      });
      await this.auditService.log({
        client: tx,
        actorUserId: user.id,
        storeId,
        action: 'store.ingredient_deleted',
        entityType: 'ingredient',
        entityId: ingredient.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        beforeData: {
          name: ingredient.name,
          slug: ingredient.slug,
          isActive: ingredient.is_active,
          isAvailable: ingredient.is_available,
        },
        afterData: { deletedAt: deletedAt.toISOString() },
      });
    });
    return { id: ingredient.id, deleted: true };
  }

  async importReferenceIngredients(
    user: AuthenticatedUser,
    storeId: string,
    dto: ImportReferenceIngredientsDto,
    context: AccessAuditContext,
  ) {
    const referenceBySlug = new Map(
      CATALOG_REFERENCE_INGREDIENTS_DATA.map((item) => [item.slug, item]),
    );

    let selected = [...CATALOG_REFERENCE_INGREDIENTS_DATA];
    if (dto.slugs !== undefined) {
      const requested = [...new Set(dto.slugs.map((slug) => slug.trim()).filter(Boolean))];
      const invalid = requested.filter((slug) => !referenceBySlug.has(slug));
      if (invalid.length > 0) {
        throw new BadRequestException(
          `Itens de referência não encontrados: ${invalid.join(', ')}.`,
        );
      }
      selected = requested.map((slug) => referenceBySlug.get(slug)!);
    }

    const categories = await this.prisma.ingredient_categories.findMany({
      select: { id: true, slug: true },
    });
    const categoryBySlug = new Map(categories.map((category) => [category.slug, category.id]));
    const missingCategories = CATALOG_REFERENCE_CATEGORIES_DATA.filter(
      (category) => !categoryBySlug.has(category.slug),
    );
    if (missingCategories.length > 0) {
      throw new ServiceUnavailableException(
        'Categorias de ingredientes não configuradas. Execute o seed do banco de dados.',
      );
    }

    const selectedSlugs = selected.map((item) => item.slug);
    const existing = await this.prisma.ingredients.findMany({
      where: { store_id: storeId, deleted_at: null, slug: { in: selectedSlugs } },
      select: { slug: true },
    });
    const existingSlugs = new Set(existing.map((item) => item.slug));
    const toCreate = selected.filter((item) => !existingSlugs.has(item.slug));

    let createdVariants = 0;
    let createdIngredients = 0;

    if (toCreate.length > 0) {
      const result = await this.prisma.$transaction(async (tx) => {
        await tx.ingredients.createMany({
          data: toCreate.map((item, index) => ({
            store_id: storeId,
            category_id: categoryBySlug.get(item.categorySlug)!,
            name: item.name,
            slug: item.slug,
            description:
              'Item importado do catálogo de referência. Ative, configure preços e registre alergênicos conforme a ficha técnica da loja.',
            allergens: [] as string[],
            is_active: false,
            is_available: false,
            sort_order: index * 10,
          })),
          skipDuplicates: true,
        });

        const created = await tx.ingredients.findMany({
          where: {
            store_id: storeId,
            deleted_at: null,
            slug: { in: toCreate.map((item) => item.slug) },
          },
          select: { id: true, slug: true },
        });
        const idBySlug = new Map(created.map((item) => [item.slug, item.id]));

        const variantRows: Prisma.ingredient_variantsCreateManyInput[] = [];
        for (const item of toCreate) {
          const ingredientId = idBySlug.get(item.slug);
          if (!ingredientId) continue;
          item.variants.forEach((variant, variantIndex) => {
            variantRows.push({
              store_id: storeId,
              ingredient_id: ingredientId,
              variant_key: variant.key,
              name: variant.name,
              price_delta_cents: 0n,
              texture_file: variant.file,
              is_active: false,
              is_available: false,
              sort_order: variantIndex * 10,
            });
          });
        }
        if (variantRows.length > 0) {
          const inserted = await tx.ingredient_variants.createMany({
            data: variantRows,
            skipDuplicates: true,
          });
          createdVariants = inserted.count;
        }
        createdIngredients = created.length;

        await this.auditService.log({
          client: tx,
          actorUserId: user.id,
          storeId,
          action: 'store.ingredients_reference_imported',
          entityType: 'store',
          entityId: storeId,
          ipAddress: context.ip ?? null,
          userAgent: context.userAgent ?? null,
          metadata: {
            requested: selected.length,
            createdIngredients,
            skippedIngredients: selected.length - createdIngredients,
            createdVariants,
          },
        });

        return created.length;
      });
      createdIngredients = result;
    }

    return {
      requested: selected.length,
      createdIngredients,
      skippedIngredients: selected.length - createdIngredients,
      createdVariants,
    };
  }

  // -------------------- Variantes de ingredientes --------------------

  async createIngredientVariant(
    user: AuthenticatedUser,
    storeId: string,
    ingredientId: string,
    dto: CreateIngredientVariantDto,
    context: AccessAuditContext,
  ) {
    const ingredient = await this.findIngredient(
      user,
      storeId,
      ingredientId,
      'store_ingredients.manage',
      context,
    );
    try {
      const variant = await this.prisma.$transaction(async (tx) => {
        const created = await tx.ingredient_variants.create({
          data: {
            store_id: storeId,
            ingredient_id: ingredient.id,
            variant_key: dto.variantKey,
            name: dto.name.trim(),
            price_delta_cents: BigInt(dto.priceDeltaCents ?? 0),
            texture_file: dto.textureFile ?? null,
            is_active: dto.isActive ?? true,
            is_available: dto.isAvailable ?? true,
            sort_order: dto.sortOrder ?? 0,
          },
        });
        await this.auditService.log({
          client: tx,
          actorUserId: user.id,
          storeId,
          action: 'store.ingredient_variant_created',
          entityType: 'ingredient_variant',
          entityId: created.id,
          ipAddress: context.ip ?? null,
          userAgent: context.userAgent ?? null,
          afterData: {
            ingredientId: created.ingredient_id,
            variantKey: created.variant_key,
            name: created.name,
            priceDeltaCents: cents(created.price_delta_cents),
            isActive: created.is_active,
            isAvailable: created.is_available,
          },
        });
        return created;
      });
      return this.mapIngredientVariant(variant);
    } catch (error) {
      this.rethrowPrismaError(
        error,
        'Já existe uma variante com esta chave ou nome para este ingrediente.',
      );
    }
  }

  async updateIngredientVariant(
    user: AuthenticatedUser,
    storeId: string,
    ingredientId: string,
    variantId: string,
    dto: UpdateIngredientVariantDto,
    context: AccessAuditContext,
  ) {
    await this.findIngredient(user, storeId, ingredientId, 'store_ingredients.manage', context);
    const variant = await this.findIngredientVariant(
      user,
      storeId,
      ingredientId,
      variantId,
      'store_ingredients.manage',
      context,
    );

    const data: Prisma.ingredient_variantsUncheckedUpdateInput = {};
    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};
    if (dto.name !== undefined) {
      data.name = dto.name.trim();
      before.name = variant.name;
      after.name = data.name;
    }
    if (dto.priceDeltaCents !== undefined) {
      data.price_delta_cents = BigInt(dto.priceDeltaCents);
      before.priceDeltaCents = cents(variant.price_delta_cents);
      after.priceDeltaCents = dto.priceDeltaCents;
    }
    if (dto.textureFile !== undefined) {
      data.texture_file = dto.textureFile;
      before.textureFile = variant.texture_file;
      after.textureFile = dto.textureFile;
    }
    if (dto.isActive !== undefined) {
      data.is_active = dto.isActive;
      before.isActive = variant.is_active;
      after.isActive = dto.isActive;
    }
    if (dto.isAvailable !== undefined) {
      data.is_available = dto.isAvailable;
      before.isAvailable = variant.is_available;
      after.isAvailable = dto.isAvailable;
    }
    if (dto.sortOrder !== undefined) {
      data.sort_order = dto.sortOrder;
      before.sortOrder = variant.sort_order;
      after.sortOrder = dto.sortOrder;
    }
    if (Object.keys(data).length === 0) {
      throw new BadRequestException('Informe ao menos um campo para atualizar.');
    }

    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        const result = await tx.ingredient_variants.update({
          where: { id: variant.id },
          data,
        });
        await this.auditService.log({
          client: tx,
          actorUserId: user.id,
          storeId,
          action: 'store.ingredient_variant_updated',
          entityType: 'ingredient_variant',
          entityId: variant.id,
          ipAddress: context.ip ?? null,
          userAgent: context.userAgent ?? null,
          beforeData: before,
          afterData: after,
        });
        return result;
      });
      return this.mapIngredientVariant(updated);
    } catch (error) {
      this.rethrowPrismaError(
        error,
        'Já existe uma variante com este nome para este ingrediente.',
      );
    }
  }

  async deleteIngredientVariant(
    user: AuthenticatedUser,
    storeId: string,
    ingredientId: string,
    variantId: string,
    context: AccessAuditContext,
  ) {
    await this.findIngredient(user, storeId, ingredientId, 'store_ingredients.manage', context);
    const variant = await this.findIngredientVariant(
      user,
      storeId,
      ingredientId,
      variantId,
      'store_ingredients.manage',
      context,
    );
    await this.prisma.$transaction(async (tx) => {
      await tx.ingredient_variants.delete({ where: { id: variant.id } });
      await this.auditService.log({
        client: tx,
        actorUserId: user.id,
        storeId,
        action: 'store.ingredient_variant_deleted',
        entityType: 'ingredient_variant',
        entityId: variant.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        beforeData: {
          ingredientId: variant.ingredient_id,
          variantKey: variant.variant_key,
          name: variant.name,
          priceDeltaCents: cents(variant.price_delta_cents),
        },
      });
    });
    return { id: variant.id, deleted: true };
  }

  // -------------------- Helpers internos --------------------

  private async findCategory(
    user: AuthenticatedUser,
    storeId: string,
    categoryId: string,
    permission: string,
    context: AccessAuditContext,
  ) {
    const category = await this.prisma.product_categories.findUnique({
      where: { id: categoryId },
    });
    if (!category || category.deleted_at !== null) {
      throw new NotFoundException('Categoria de produto não encontrada.');
    }
    await this.storeAccess.assertResourceInStore(
      user,
      storeId,
      category.store_id,
      permission,
      context,
    );
    return category;
  }

  private async findIngredient(
    user: AuthenticatedUser,
    storeId: string,
    ingredientId: string,
    permission: string,
    context: AccessAuditContext,
  ) {
    const ingredient = await this.prisma.ingredients.findUnique({
      where: { id: ingredientId },
      include: INGREDIENT_INCLUDE,
    });
    if (!ingredient || ingredient.deleted_at !== null) {
      throw new NotFoundException('Ingrediente não encontrado.');
    }
    await this.storeAccess.assertResourceInStore(
      user,
      storeId,
      ingredient.store_id,
      permission,
      context,
    );
    return ingredient;
  }

  private async findIngredientVariant(
    user: AuthenticatedUser,
    storeId: string,
    ingredientId: string,
    variantId: string,
    permission: string,
    context: AccessAuditContext,
  ) {
    const variant = await this.prisma.ingredient_variants.findUnique({
      where: { id: variantId },
    });
    if (!variant) throw new NotFoundException('Variante de ingrediente não encontrada.');
    await this.storeAccess.assertResourceInStore(
      user,
      storeId,
      variant.store_id,
      permission,
      context,
    );
    if (variant.ingredient_id !== ingredientId) {
      throw new NotFoundException('Variante de ingrediente não encontrada.');
    }
    return variant;
  }

  private async assertIngredientCategoryExists(categoryId: string): Promise<void> {
    const category = await this.prisma.ingredient_categories.findUnique({
      where: { id: categoryId },
      select: { id: true, is_active: true },
    });
    if (!category || !category.is_active) {
      throw new BadRequestException('Categoria de ingrediente inválida.');
    }
  }

  private rethrowPrismaError(error: unknown, conflictMessage: string): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') throw new ConflictException(conflictMessage);
      if (error.code === 'P2003') {
        throw new BadRequestException('Referência inválida para a loja informada.');
      }
    }
    throw error;
  }

  private mapCategory(category: {
    id: string;
    store_id: string;
    name: string;
    slug: string;
    description: string | null;
    image_url: string | null;
    sort_order: number;
    is_active: boolean;
    created_at: Date;
    updated_at: Date;
  }) {
    return {
      id: category.id,
      storeId: category.store_id,
      name: category.name,
      slug: category.slug,
      description: category.description,
      imageUrl: category.image_url,
      sortOrder: category.sort_order,
      isActive: category.is_active,
      createdAt: category.created_at,
      updatedAt: category.updated_at,
    };
  }

  private mapIngredient(ingredient: IngredientWithRelations) {
    return {
      id: ingredient.id,
      storeId: ingredient.store_id,
      categoryId: ingredient.category_id,
      category: {
        id: ingredient.ingredient_categories.id,
        slug: ingredient.ingredient_categories.slug,
        name: ingredient.ingredient_categories.name,
      },
      name: ingredient.name,
      slug: ingredient.slug,
      description: ingredient.description,
      imageUrl: ingredient.image_url,
      allergens: ingredient.allergens,
      isActive: ingredient.is_active,
      isAvailable: ingredient.is_available,
      sortOrder: ingredient.sort_order,
      variants: ingredient.ingredient_variants.map((variant) => this.mapIngredientVariant(variant)),
      createdAt: ingredient.created_at,
      updatedAt: ingredient.updated_at,
    };
  }

  private mapIngredientVariant(variant: IngredientVariantRecord) {
    return {
      id: variant.id,
      storeId: variant.store_id,
      ingredientId: variant.ingredient_id,
      variantKey: variant.variant_key,
      name: variant.name,
      priceDeltaCents: cents(variant.price_delta_cents),
      textureFile: variant.texture_file,
      isActive: variant.is_active,
      isAvailable: variant.is_available,
      sortOrder: variant.sort_order,
      createdAt: variant.created_at,
      updatedAt: variant.updated_at,
    };
  }
}
