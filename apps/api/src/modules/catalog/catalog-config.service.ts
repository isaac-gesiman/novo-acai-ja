import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { StoreAccessService, AccessAuditContext } from '../access-control/store-access.service';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import {
  AddProductIngredientDto,
  CreateProductSizeDto,
  CreateProductVariantDto,
  UpdateProductIngredientDto,
  UpdateProductSizeDto,
  UpdateProductVariantDto,
} from './dto/product-config.dto';
import {
  AttachCustomizationGroupDto,
  CreateCustomizationGroupDto,
  CreateCustomizationOptionDto,
  CreateCustomizationStepDto,
  UpdateCustomizationGroupDto,
  UpdateCustomizationOptionDto,
  UpdateCustomizationStepDto,
  UpdateProductCustomizationGroupDto,
  UpsertSizeCustomizationLimitDto,
} from './dto/customization.dto';

function cents(value: bigint | number | null | undefined): number {
  return value === null || value === undefined ? 0 : Number(value);
}

const INGREDIENT_CATEGORY_SELECT = { id: true, slug: true, name: true } as const;

const PRODUCT_INGREDIENT_INCLUDE = {
  ingredients: {
    include: {
      ingredient_categories: { select: INGREDIENT_CATEGORY_SELECT },
      ingredient_variants: { orderBy: [{ sort_order: 'asc' as const }, { name: 'asc' as const }] },
    },
  },
} satisfies Prisma.product_ingredientsInclude;

type ProductIngredientWithRelations = Prisma.product_ingredientsGetPayload<{
  include: typeof PRODUCT_INGREDIENT_INCLUDE;
}>;

const CUSTOMIZATION_GROUP_INCLUDE = {
  customization_steps: { select: { id: true, name: true, sort_order: true } },
  customization_options: { orderBy: [{ sort_order: 'asc' as const }, { name: 'asc' as const }] },
} satisfies Prisma.customization_groupsInclude;

type CustomizationGroupWithRelations = Prisma.customization_groupsGetPayload<{
  include: typeof CUSTOMIZATION_GROUP_INCLUDE;
}>;

@Injectable()
export class CatalogConfigService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly storeAccess: StoreAccessService,
  ) {}

  // -------------------- Tamanhos do produto --------------------

  async listSizes(
    user: AuthenticatedUser,
    storeId: string,
    productId: string,
    context: AccessAuditContext,
  ) {
    const product = await this.findStoreProduct(
      user,
      storeId,
      productId,
      'store_catalog.view',
      context,
    );
    const sizes = await this.prisma.product_sizes.findMany({
      where: { product_id: product.id, store_id: storeId },
      orderBy: [{ sort_order: 'asc' }, { volume_ml: 'asc' }],
    });
    return { items: sizes.map((size) => this.mapSize(size)) };
  }

  async createSize(
    user: AuthenticatedUser,
    storeId: string,
    productId: string,
    dto: CreateProductSizeDto,
    context: AccessAuditContext,
  ) {
    const product = await this.findStoreProduct(
      user,
      storeId,
      productId,
      'store_catalog.manage',
      context,
    );

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        if (dto.isDefault === true) {
          await tx.product_sizes.updateMany({
            where: { product_id: product.id, store_id: storeId, is_default: true },
            data: { is_default: false },
          });
        }
        const size = await tx.product_sizes.create({
          data: {
            product_id: product.id,
            store_id: storeId,
            name: dto.name.trim(),
            volume_ml: dto.volumeMl,
            price_cents: BigInt(dto.priceCents),
            compare_at_price_cents:
              dto.compareAtPriceCents === undefined ? null : BigInt(dto.compareAtPriceCents),
            is_default: dto.isDefault ?? false,
            is_active: dto.isActive ?? true,
            sort_order: dto.sortOrder ?? 0,
          },
        });
        await this.auditService.log({
          client: tx,
          actorUserId: user.id,
          storeId,
          action: 'store.product_size_created',
          entityType: 'product_size',
          entityId: size.id,
          ipAddress: context.ip ?? null,
          userAgent: context.userAgent ?? null,
          afterData: this.sizeAuditData(size),
        });
        return size;
      });
      return this.mapSize(created);
    } catch (error) {
      this.rethrowPrismaError(error, 'Já existe um tamanho com este nome para o produto.');
    }
  }

  async updateSize(
    user: AuthenticatedUser,
    storeId: string,
    productId: string,
    sizeId: string,
    dto: UpdateProductSizeDto,
    context: AccessAuditContext,
  ) {
    await this.findStoreProduct(user, storeId, productId, 'store_catalog.manage', context);
    const size = await this.findProductSize(
      user,
      storeId,
      productId,
      sizeId,
      'store_catalog.manage',
      context,
    );

    const data: Prisma.product_sizesUncheckedUpdateInput = {};
    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};

    if (dto.name !== undefined) {
      data.name = dto.name.trim();
      before.name = size.name;
      after.name = data.name;
    }
    if (dto.volumeMl !== undefined) {
      data.volume_ml = dto.volumeMl;
      before.volumeMl = size.volume_ml;
      after.volumeMl = dto.volumeMl;
    }
    if (dto.priceCents !== undefined) {
      data.price_cents = BigInt(dto.priceCents);
      before.priceCents = cents(size.price_cents);
      after.priceCents = dto.priceCents;
    }
    if (dto.compareAtPriceCents !== undefined) {
      data.compare_at_price_cents =
        dto.compareAtPriceCents === null ? null : BigInt(dto.compareAtPriceCents);
      before.compareAtPriceCents =
        size.compare_at_price_cents === null ? null : cents(size.compare_at_price_cents);
      after.compareAtPriceCents = dto.compareAtPriceCents;
    }
    if (dto.isDefault !== undefined) {
      data.is_default = dto.isDefault;
      before.isDefault = size.is_default;
      after.isDefault = dto.isDefault;
    }
    if (dto.isActive !== undefined) {
      data.is_active = dto.isActive;
      before.isActive = size.is_active;
      after.isActive = dto.isActive;
    }
    if (dto.sortOrder !== undefined) {
      data.sort_order = dto.sortOrder;
      before.sortOrder = size.sort_order;
      after.sortOrder = dto.sortOrder;
    }
    if (Object.keys(data).length === 0) {
      throw new BadRequestException('Informe ao menos um campo para atualizar.');
    }

    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        if (dto.isDefault === true) {
          await tx.product_sizes.updateMany({
            where: {
              product_id: productId,
              store_id: storeId,
              is_default: true,
              id: { not: size.id },
            },
            data: { is_default: false },
          });
        }
        const result = await tx.product_sizes.update({ where: { id: size.id }, data });
        await this.auditService.log({
          client: tx,
          actorUserId: user.id,
          storeId,
          action: 'store.product_size_updated',
          entityType: 'product_size',
          entityId: size.id,
          ipAddress: context.ip ?? null,
          userAgent: context.userAgent ?? null,
          beforeData: before,
          afterData: after,
        });
        return result;
      });
      return this.mapSize(updated);
    } catch (error) {
      this.rethrowPrismaError(error, 'Já existe um tamanho com este nome para o produto.');
    }
  }

  async updateSizeAvailability(
    user: AuthenticatedUser,
    storeId: string,
    productId: string,
    sizeId: string,
    isActive: boolean,
    context: AccessAuditContext,
  ) {
    await this.findStoreProduct(user, storeId, productId, 'store_products.availability', context);
    const size = await this.findProductSize(
      user,
      storeId,
      productId,
      sizeId,
      'store_products.availability',
      context,
    );
    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.product_sizes.update({
        where: { id: size.id },
        data: { is_active: isActive },
      });
      await this.auditService.log({
        client: tx,
        actorUserId: user.id,
        storeId,
        action: 'store.product_size_availability_updated',
        entityType: 'product_size',
        entityId: size.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        beforeData: { isActive: size.is_active },
        afterData: { isActive },
      });
      return result;
    });
    return this.mapSize(updated);
  }

  async deleteSize(
    user: AuthenticatedUser,
    storeId: string,
    productId: string,
    sizeId: string,
    context: AccessAuditContext,
  ) {
    await this.findStoreProduct(user, storeId, productId, 'store_catalog.manage', context);
    const size = await this.findProductSize(
      user,
      storeId,
      productId,
      sizeId,
      'store_catalog.manage',
      context,
    );
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.product_sizes.delete({ where: { id: size.id } });
        await this.auditService.log({
          client: tx,
          actorUserId: user.id,
          storeId,
          action: 'store.product_size_deleted',
          entityType: 'product_size',
          entityId: size.id,
          ipAddress: context.ip ?? null,
          userAgent: context.userAgent ?? null,
          beforeData: this.sizeAuditData(size),
        });
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
        throw new ConflictException(
          'Tamanho em uso por pedidos ou carrinhos não pode ser excluído. Desative-o para ocultá-lo do cardápio.',
        );
      }
      throw error;
    }
    return { id: size.id, deleted: true };
  }

  // -------------------- Variações do produto --------------------

  async listVariants(
    user: AuthenticatedUser,
    storeId: string,
    productId: string,
    context: AccessAuditContext,
  ) {
    const product = await this.findStoreProduct(
      user,
      storeId,
      productId,
      'store_catalog.view',
      context,
    );
    const variants = await this.prisma.product_variants.findMany({
      where: { product_id: product.id, store_id: storeId },
      orderBy: [{ sort_order: 'asc' }, { name: 'asc' }],
    });
    return { items: variants.map((variant) => this.mapProductVariant(variant)) };
  }

  async createVariant(
    user: AuthenticatedUser,
    storeId: string,
    productId: string,
    dto: CreateProductVariantDto,
    context: AccessAuditContext,
  ) {
    const product = await this.findStoreProduct(
      user,
      storeId,
      productId,
      'store_catalog.manage',
      context,
    );
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const variant = await tx.product_variants.create({
          data: {
            product_id: product.id,
            store_id: storeId,
            name: dto.name.trim(),
            sku: dto.sku?.trim() || null,
            price_delta_cents: BigInt(dto.priceDeltaCents ?? 0),
            is_active: dto.isActive ?? true,
            sort_order: dto.sortOrder ?? 0,
          },
        });
        await this.auditService.log({
          client: tx,
          actorUserId: user.id,
          storeId,
          action: 'store.product_variant_created',
          entityType: 'product_variant',
          entityId: variant.id,
          ipAddress: context.ip ?? null,
          userAgent: context.userAgent ?? null,
          afterData: this.productVariantAuditData(variant),
        });
        return variant;
      });
      return this.mapProductVariant(created);
    } catch (error) {
      this.rethrowPrismaError(error, 'Já existe uma variação com este nome para o produto.');
    }
  }

  async updateVariant(
    user: AuthenticatedUser,
    storeId: string,
    productId: string,
    variantId: string,
    dto: UpdateProductVariantDto,
    context: AccessAuditContext,
  ) {
    await this.findStoreProduct(user, storeId, productId, 'store_catalog.manage', context);
    const variant = await this.findProductVariant(
      user,
      storeId,
      productId,
      variantId,
      'store_catalog.manage',
      context,
    );

    const data: Prisma.product_variantsUncheckedUpdateInput = {};
    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};
    if (dto.name !== undefined) {
      data.name = dto.name.trim();
      before.name = variant.name;
      after.name = data.name;
    }
    if (dto.sku !== undefined) {
      data.sku = dto.sku.trim() || null;
      before.sku = variant.sku;
      after.sku = data.sku;
    }
    if (dto.priceDeltaCents !== undefined) {
      data.price_delta_cents = BigInt(dto.priceDeltaCents);
      before.priceDeltaCents = cents(variant.price_delta_cents);
      after.priceDeltaCents = dto.priceDeltaCents;
    }
    if (dto.isActive !== undefined) {
      data.is_active = dto.isActive;
      before.isActive = variant.is_active;
      after.isActive = dto.isActive;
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
        const result = await tx.product_variants.update({ where: { id: variant.id }, data });
        await this.auditService.log({
          client: tx,
          actorUserId: user.id,
          storeId,
          action: 'store.product_variant_updated',
          entityType: 'product_variant',
          entityId: variant.id,
          ipAddress: context.ip ?? null,
          userAgent: context.userAgent ?? null,
          beforeData: before,
          afterData: after,
        });
        return result;
      });
      return this.mapProductVariant(updated);
    } catch (error) {
      this.rethrowPrismaError(error, 'Já existe uma variação com este nome para o produto.');
    }
  }

  async deleteVariant(
    user: AuthenticatedUser,
    storeId: string,
    productId: string,
    variantId: string,
    context: AccessAuditContext,
  ) {
    await this.findStoreProduct(user, storeId, productId, 'store_catalog.manage', context);
    const variant = await this.findProductVariant(
      user,
      storeId,
      productId,
      variantId,
      'store_catalog.manage',
      context,
    );
    await this.prisma.$transaction(async (tx) => {
      await tx.product_variants.delete({ where: { id: variant.id } });
      await this.auditService.log({
        client: tx,
        actorUserId: user.id,
        storeId,
        action: 'store.product_variant_deleted',
        entityType: 'product_variant',
        entityId: variant.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        beforeData: this.productVariantAuditData(variant),
      });
    });
    return { id: variant.id, deleted: true };
  }

  // -------------------- Ingredientes vinculados ao produto --------------------

  async listProductIngredients(
    user: AuthenticatedUser,
    storeId: string,
    productId: string,
    context: AccessAuditContext,
  ) {
    const product = await this.findStoreProduct(
      user,
      storeId,
      productId,
      'store_catalog.view',
      context,
    );
    const links = await this.prisma.product_ingredients.findMany({
      where: { product_id: product.id, store_id: storeId },
      orderBy: [{ sort_order: 'asc' }, { created_at: 'asc' }],
      include: PRODUCT_INGREDIENT_INCLUDE,
    });
    return { items: links.map((link) => this.mapProductIngredient(link)) };
  }

  async addProductIngredient(
    user: AuthenticatedUser,
    storeId: string,
    productId: string,
    dto: AddProductIngredientDto,
    context: AccessAuditContext,
  ) {
    const product = await this.findStoreProduct(
      user,
      storeId,
      productId,
      'store_catalog.manage',
      context,
    );
    const ingredient = await this.prisma.ingredients.findUnique({
      where: { id: dto.ingredientId },
      include: PRODUCT_INGREDIENT_INCLUDE.ingredients.include,
    });
    if (!ingredient || ingredient.deleted_at !== null || ingredient.store_id !== storeId) {
      throw new BadRequestException('Ingrediente não pertence à loja informada.');
    }
    const existing = await this.prisma.product_ingredients.findUnique({
      where: {
        product_id_ingredient_id: {
          product_id: product.id,
          ingredient_id: ingredient.id,
        },
      },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('Este ingrediente já está vinculado ao produto.');
    }

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const link = await tx.product_ingredients.create({
          data: {
            product_id: product.id,
            store_id: storeId,
            ingredient_id: ingredient.id,
            is_default: dto.isDefault ?? false,
            is_available: dto.isAvailable ?? true,
            extra_price_cents: BigInt(dto.extraPriceCents ?? 0),
            max_quantity: dto.maxQuantity ?? 1,
            sort_order: dto.sortOrder ?? 0,
          },
          include: PRODUCT_INGREDIENT_INCLUDE,
        });
        await this.auditService.log({
          client: tx,
          actorUserId: user.id,
          storeId,
          action: 'store.product_ingredient_added',
          entityType: 'product_ingredient',
          entityId: link.id,
          ipAddress: context.ip ?? null,
          userAgent: context.userAgent ?? null,
          afterData: {
            productId: link.product_id,
            ingredientId: link.ingredient_id,
            extraPriceCents: cents(link.extra_price_cents),
            maxQuantity: link.max_quantity,
            isDefault: link.is_default,
            isAvailable: link.is_available,
          },
        });
        return link;
      });
      return this.mapProductIngredient(created);
    } catch (error) {
      this.rethrowPrismaError(error, 'Este ingrediente já está vinculado ao produto.');
    }
  }

  async updateProductIngredient(
    user: AuthenticatedUser,
    storeId: string,
    productId: string,
    linkId: string,
    dto: UpdateProductIngredientDto,
    context: AccessAuditContext,
  ) {
    await this.findStoreProduct(user, storeId, productId, 'store_catalog.manage', context);
    const link = await this.findProductIngredient(
      user,
      storeId,
      productId,
      linkId,
      'store_catalog.manage',
      context,
    );

    const data: Prisma.product_ingredientsUncheckedUpdateInput = {};
    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};
    if (dto.isDefault !== undefined) {
      data.is_default = dto.isDefault;
      before.isDefault = link.is_default;
      after.isDefault = dto.isDefault;
    }
    if (dto.isAvailable !== undefined) {
      data.is_available = dto.isAvailable;
      before.isAvailable = link.is_available;
      after.isAvailable = dto.isAvailable;
    }
    if (dto.extraPriceCents !== undefined) {
      data.extra_price_cents = BigInt(dto.extraPriceCents);
      before.extraPriceCents = cents(link.extra_price_cents);
      after.extraPriceCents = dto.extraPriceCents;
    }
    if (dto.maxQuantity !== undefined) {
      data.max_quantity = dto.maxQuantity;
      before.maxQuantity = link.max_quantity;
      after.maxQuantity = dto.maxQuantity;
    }
    if (dto.sortOrder !== undefined) {
      data.sort_order = dto.sortOrder;
      before.sortOrder = link.sort_order;
      after.sortOrder = dto.sortOrder;
    }
    if (Object.keys(data).length === 0) {
      throw new BadRequestException('Informe ao menos um campo para atualizar.');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.product_ingredients.update({
        where: { id: link.id },
        data,
        include: PRODUCT_INGREDIENT_INCLUDE,
      });
      await this.auditService.log({
        client: tx,
        actorUserId: user.id,
        storeId,
        action: 'store.product_ingredient_updated',
        entityType: 'product_ingredient',
        entityId: link.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        beforeData: before,
        afterData: after,
      });
      return result;
    });
    return this.mapProductIngredient(updated);
  }

  async removeProductIngredient(
    user: AuthenticatedUser,
    storeId: string,
    productId: string,
    linkId: string,
    context: AccessAuditContext,
  ) {
    await this.findStoreProduct(user, storeId, productId, 'store_catalog.manage', context);
    const link = await this.findProductIngredient(
      user,
      storeId,
      productId,
      linkId,
      'store_catalog.manage',
      context,
    );
    await this.prisma.$transaction(async (tx) => {
      await tx.product_ingredients.delete({ where: { id: link.id } });
      await this.auditService.log({
        client: tx,
        actorUserId: user.id,
        storeId,
        action: 'store.product_ingredient_removed',
        entityType: 'product_ingredient',
        entityId: link.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        beforeData: {
          productId: link.product_id,
          ingredientId: link.ingredient_id,
          extraPriceCents: cents(link.extra_price_cents),
          maxQuantity: link.max_quantity,
        },
      });
    });
    return { id: link.id, removed: true };
  }

  // -------------------- Etapas de personalização --------------------

  async listSteps(storeId: string) {
    const steps = await this.prisma.customization_steps.findMany({
      where: { store_id: storeId },
      orderBy: [{ sort_order: 'asc' }, { name: 'asc' }],
      include: { _count: { select: { customization_groups: true } } },
    });
    return {
      items: steps.map((step) => ({
        id: step.id,
        storeId: step.store_id,
        name: step.name,
        description: step.description,
        sortOrder: step.sort_order,
        isActive: step.is_active,
        groupsCount: step._count.customization_groups,
        createdAt: step.created_at,
        updatedAt: step.updated_at,
      })),
    };
  }

  async createStep(
    user: AuthenticatedUser,
    storeId: string,
    dto: CreateCustomizationStepDto,
    context: AccessAuditContext,
  ) {
    const name = dto.name.trim();
    const existing = await this.prisma.customization_steps.findUnique({
      where: { store_id_name: { store_id: storeId, name } },
      select: { id: true },
    });
    if (existing) throw new ConflictException('Já existe uma etapa com este nome nesta loja.');

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const step = await tx.customization_steps.create({
          data: {
            store_id: storeId,
            name,
            description: dto.description?.trim() || null,
            sort_order: dto.sortOrder ?? 0,
            is_active: dto.isActive ?? true,
          },
        });
        await this.auditService.log({
          client: tx,
          actorUserId: user.id,
          storeId,
          action: 'store.customization_step_created',
          entityType: 'customization_step',
          entityId: step.id,
          ipAddress: context.ip ?? null,
          userAgent: context.userAgent ?? null,
          afterData: { name: step.name, sortOrder: step.sort_order, isActive: step.is_active },
        });
        return step;
      });
      return {
        id: created.id,
        storeId: created.store_id,
        name: created.name,
        description: created.description,
        sortOrder: created.sort_order,
        isActive: created.is_active,
        createdAt: created.created_at,
        updatedAt: created.updated_at,
      };
    } catch (error) {
      this.rethrowPrismaError(error, 'Já existe uma etapa com este nome nesta loja.');
    }
  }

  async updateStep(
    user: AuthenticatedUser,
    storeId: string,
    stepId: string,
    dto: UpdateCustomizationStepDto,
    context: AccessAuditContext,
  ) {
    const step = await this.findStep(user, storeId, stepId, 'store_catalog.manage', context);
    const data: Prisma.customization_stepsUncheckedUpdateInput = {};
    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};
    if (dto.name !== undefined) {
      data.name = dto.name.trim();
      before.name = step.name;
      after.name = data.name;
    }
    if (dto.description !== undefined) {
      data.description = dto.description.trim() || null;
      before.description = step.description;
      after.description = data.description;
    }
    if (dto.sortOrder !== undefined) {
      data.sort_order = dto.sortOrder;
      before.sortOrder = step.sort_order;
      after.sortOrder = dto.sortOrder;
    }
    if (dto.isActive !== undefined) {
      data.is_active = dto.isActive;
      before.isActive = step.is_active;
      after.isActive = dto.isActive;
    }
    if (Object.keys(data).length === 0) {
      throw new BadRequestException('Informe ao menos um campo para atualizar.');
    }

    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        const result = await tx.customization_steps.update({ where: { id: step.id }, data });
        await this.auditService.log({
          client: tx,
          actorUserId: user.id,
          storeId,
          action: 'store.customization_step_updated',
          entityType: 'customization_step',
          entityId: step.id,
          ipAddress: context.ip ?? null,
          userAgent: context.userAgent ?? null,
          beforeData: before,
          afterData: after,
        });
        return result;
      });
      return {
        id: updated.id,
        storeId: updated.store_id,
        name: updated.name,
        description: updated.description,
        sortOrder: updated.sort_order,
        isActive: updated.is_active,
        createdAt: updated.created_at,
        updatedAt: updated.updated_at,
      };
    } catch (error) {
      this.rethrowPrismaError(error, 'Já existe uma etapa com este nome nesta loja.');
    }
  }

  async deleteStep(
    user: AuthenticatedUser,
    storeId: string,
    stepId: string,
    context: AccessAuditContext,
  ) {
    const step = await this.findStep(user, storeId, stepId, 'store_catalog.manage', context);
    const groupsCount = await this.prisma.customization_groups.count({
      where: { step_id: step.id, store_id: storeId },
    });
    if (groupsCount > 0) {
      throw new ConflictException(
        'Etapa possui grupos de personalização. Remova ou mova os grupos antes de excluí-la.',
      );
    }
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.customization_steps.delete({ where: { id: step.id } });
        await this.auditService.log({
          client: tx,
          actorUserId: user.id,
          storeId,
          action: 'store.customization_step_deleted',
          entityType: 'customization_step',
          entityId: step.id,
          ipAddress: context.ip ?? null,
          userAgent: context.userAgent ?? null,
          beforeData: { name: step.name, sortOrder: step.sort_order },
        });
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
        throw new ConflictException('Etapa em uso não pode ser excluída.');
      }
      throw error;
    }
    return { id: step.id, deleted: true };
  }

  // -------------------- Grupos e opções de personalização --------------------

  async listGroups(storeId: string) {
    const groups = await this.prisma.customization_groups.findMany({
      where: { store_id: storeId },
      orderBy: [{ sort_order: 'asc' }, { name: 'asc' }],
      include: CUSTOMIZATION_GROUP_INCLUDE,
    });
    return { items: groups.map((group) => this.mapGroup(group)) };
  }

  async createGroup(
    user: AuthenticatedUser,
    storeId: string,
    dto: CreateCustomizationGroupDto,
    context: AccessAuditContext,
  ) {
    const step = await this.prisma.customization_steps.findUnique({
      where: { id: dto.stepId },
      select: { id: true, store_id: true },
    });
    if (!step || step.store_id !== storeId) {
      throw new BadRequestException('Etapa de personalização não pertence à loja informada.');
    }

    const selectionType = dto.selectionType ?? 'multiple';
    if (selectionType === 'single' && dto.maxSelections !== undefined && dto.maxSelections !== 1) {
      throw new BadRequestException('Grupo de seleção única deve permitir exatamente 1 seleção.');
    }
    const rules = this.validateGroupRules({
      selectionType,
      minSelections: dto.minSelections ?? 0,
      maxSelections:
        selectionType === 'single' ? 1 : (dto.maxSelections ?? null),
      isRequired: dto.isRequired ?? false,
      allowQuantity: dto.allowQuantity ?? false,
      minQuantityPerOption: dto.minQuantityPerOption ?? 1,
      maxQuantityPerOption: dto.maxQuantityPerOption ?? 1,
    });

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const group = await tx.customization_groups.create({
          data: {
            store_id: storeId,
            step_id: step.id,
            name: dto.name.trim(),
            slug: dto.slug,
            description: dto.description?.trim() || null,
            selection_type: rules.selectionType,
            min_selections: rules.minSelections,
            max_selections: rules.maxSelections,
            is_required: rules.isRequired,
            allow_quantity: rules.allowQuantity,
            min_quantity_per_option: rules.minQuantityPerOption,
            max_quantity_per_option: rules.maxQuantityPerOption,
            sort_order: dto.sortOrder ?? 0,
            is_active: dto.isActive ?? true,
          },
          include: CUSTOMIZATION_GROUP_INCLUDE,
        });
        await this.auditService.log({
          client: tx,
          actorUserId: user.id,
          storeId,
          action: 'store.customization_group_created',
          entityType: 'customization_group',
          entityId: group.id,
          ipAddress: context.ip ?? null,
          userAgent: context.userAgent ?? null,
          afterData: this.groupAuditData(group),
        });
        return group;
      });
      return this.mapGroup(created);
    } catch (error) {
      this.rethrowPrismaError(error, 'Já existe um grupo de personalização com este slug nesta loja.');
    }
  }

  async updateGroup(
    user: AuthenticatedUser,
    storeId: string,
    groupId: string,
    dto: UpdateCustomizationGroupDto,
    context: AccessAuditContext,
  ) {
    const group = await this.findGroup(user, storeId, groupId, 'store_catalog.manage', context);
    const nextSelectionType = dto.selectionType ?? group.selection_type;
    let nextMaxSelections =
      dto.maxSelections !== undefined ? dto.maxSelections : group.max_selections;
    if (nextSelectionType === 'single') {
      if (dto.maxSelections !== undefined && dto.maxSelections !== 1) {
        throw new BadRequestException('Grupo de seleção única deve permitir exatamente 1 seleção.');
      }
      nextMaxSelections = 1;
    }
    const rules = this.validateGroupRules({
      selectionType: nextSelectionType,
      minSelections: dto.minSelections ?? group.min_selections,
      maxSelections: nextMaxSelections,
      isRequired: dto.isRequired ?? group.is_required,
      allowQuantity: dto.allowQuantity ?? group.allow_quantity,
      minQuantityPerOption: dto.minQuantityPerOption ?? group.min_quantity_per_option,
      maxQuantityPerOption: dto.maxQuantityPerOption ?? group.max_quantity_per_option,
    });

    const incompatibleOption = await this.prisma.customization_options.findFirst({
      where: {
        group_id: group.id,
        store_id: storeId,
        max_quantity: { gt: rules.allowQuantity ? rules.maxQuantityPerOption : 1 },
      },
      select: { id: true, name: true, max_quantity: true },
    });
    if (incompatibleOption) {
      throw new BadRequestException(
        `A opção '${incompatibleOption.name}' permite quantidade ${incompatibleOption.max_quantity}, acima do novo limite do grupo.`,
      );
    }

    const data: Prisma.customization_groupsUncheckedUpdateInput = {};
    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};
    if (dto.name !== undefined) {
      data.name = dto.name.trim();
      before.name = group.name;
      after.name = data.name;
    }
    if (dto.description !== undefined) {
      data.description = dto.description.trim() || null;
      before.description = group.description;
      after.description = data.description;
    }
    if (dto.selectionType !== undefined) {
      data.selection_type = rules.selectionType;
      before.selectionType = group.selection_type;
      after.selectionType = rules.selectionType;
    }
    if (dto.minSelections !== undefined || dto.selectionType !== undefined || dto.isRequired !== undefined) {
      data.min_selections = rules.minSelections;
      before.minSelections = group.min_selections;
      after.minSelections = rules.minSelections;
    }
    if (
      dto.maxSelections !== undefined ||
      dto.selectionType !== undefined ||
      rules.maxSelections !== group.max_selections
    ) {
      data.max_selections = rules.maxSelections;
      before.maxSelections = group.max_selections;
      after.maxSelections = rules.maxSelections;
    }
    if (dto.isRequired !== undefined) {
      data.is_required = rules.isRequired;
      before.isRequired = group.is_required;
      after.isRequired = rules.isRequired;
    }
    if (dto.allowQuantity !== undefined) {
      data.allow_quantity = rules.allowQuantity;
      before.allowQuantity = group.allow_quantity;
      after.allowQuantity = rules.allowQuantity;
    }
    if (
      dto.minQuantityPerOption !== undefined ||
      dto.allowQuantity !== undefined ||
      dto.maxQuantityPerOption !== undefined
    ) {
      data.min_quantity_per_option = rules.minQuantityPerOption;
      data.max_quantity_per_option = rules.maxQuantityPerOption;
      before.minQuantityPerOption = group.min_quantity_per_option;
      before.maxQuantityPerOption = group.max_quantity_per_option;
      after.minQuantityPerOption = rules.minQuantityPerOption;
      after.maxQuantityPerOption = rules.maxQuantityPerOption;
    }
    if (dto.sortOrder !== undefined) {
      data.sort_order = dto.sortOrder;
      before.sortOrder = group.sort_order;
      after.sortOrder = dto.sortOrder;
    }
    if (dto.isActive !== undefined) {
      data.is_active = dto.isActive;
      before.isActive = group.is_active;
      after.isActive = dto.isActive;
    }
    if (Object.keys(data).length === 0) {
      throw new BadRequestException('Informe ao menos um campo para atualizar.');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.customization_groups.update({
        where: { id: group.id },
        data,
        include: CUSTOMIZATION_GROUP_INCLUDE,
      });
      await this.auditService.log({
        client: tx,
        actorUserId: user.id,
        storeId,
        action: 'store.customization_group_updated',
        entityType: 'customization_group',
        entityId: group.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        beforeData: before,
        afterData: after,
      });
      return result;
    });
    return this.mapGroup(updated);
  }

  async deleteGroup(
    user: AuthenticatedUser,
    storeId: string,
    groupId: string,
    context: AccessAuditContext,
  ) {
    const group = await this.findGroup(user, storeId, groupId, 'store_catalog.manage', context);
    const attachedProductsCount = await this.prisma.product_customization_groups.count({
      where: { customization_group_id: group.id, store_id: storeId },
    });
    if (attachedProductsCount > 0) {
      throw new ConflictException(
        'Grupo de personalização vinculado a produtos não pode ser excluído. Desative-o para ocultá-lo do cardápio.',
      );
    }
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.customization_groups.delete({ where: { id: group.id } });
        await this.auditService.log({
          client: tx,
          actorUserId: user.id,
          storeId,
          action: 'store.customization_group_deleted',
          entityType: 'customization_group',
          entityId: group.id,
          ipAddress: context.ip ?? null,
          userAgent: context.userAgent ?? null,
          beforeData: this.groupAuditData(group),
        });
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
        throw new ConflictException(
          'Grupo de personalização em uso por pedidos não pode ser excluído. Desative-o.',
        );
      }
      this.rethrowPrismaError(error, 'Não foi possível excluir o grupo de personalização.');
    }
    return { id: group.id, deleted: true };
  }

  async listOptions(
    user: AuthenticatedUser,
    storeId: string,
    groupId: string,
    context: AccessAuditContext,
  ) {
    const group = await this.findGroup(user, storeId, groupId, 'store_catalog.view', context);
    const options = await this.prisma.customization_options.findMany({
      where: { group_id: group.id, store_id: storeId },
      orderBy: [{ sort_order: 'asc' }, { name: 'asc' }],
    });
    return { items: options.map((option) => this.mapOption(option)) };
  }

  async createOption(
    user: AuthenticatedUser,
    storeId: string,
    groupId: string,
    dto: CreateCustomizationOptionDto,
    context: AccessAuditContext,
  ) {
    const group = await this.findGroup(user, storeId, groupId, 'store_catalog.manage', context);
    if (dto.ingredientId) {
      await this.assertIngredientInStore(storeId, dto.ingredientId);
    }
    const maxQuantity = this.validateOptionQuantity(
      group,
      dto.maxQuantity ?? 1,
      dto.maxQuantity === undefined,
    );
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const option = await tx.customization_options.create({
          data: {
            store_id: storeId,
            group_id: group.id,
            ingredient_id: dto.ingredientId ?? null,
            name: dto.name.trim(),
            description: dto.description?.trim() || null,
            image_url: dto.imageUrl ?? null,
            price_delta_cents: BigInt(dto.priceDeltaCents ?? 0),
            portion_ml: dto.portionMl ?? null,
            max_quantity: maxQuantity,
            is_default: dto.isDefault ?? false,
            is_active: dto.isActive ?? true,
            sort_order: dto.sortOrder ?? 0,
          },
        });
        await this.auditService.log({
          client: tx,
          actorUserId: user.id,
          storeId,
          action: 'store.customization_option_created',
          entityType: 'customization_option',
          entityId: option.id,
          ipAddress: context.ip ?? null,
          userAgent: context.userAgent ?? null,
          afterData: this.optionAuditData(option),
        });
        return option;
      });
      return this.mapOption(created);
    } catch (error) {
      this.rethrowPrismaError(error, 'Já existe uma opção com este nome neste grupo.');
    }
  }

  async updateOption(
    user: AuthenticatedUser,
    storeId: string,
    groupId: string,
    optionId: string,
    dto: UpdateCustomizationOptionDto,
    context: AccessAuditContext,
  ) {
    const group = await this.findGroup(user, storeId, groupId, 'store_catalog.manage', context);
    const option = await this.findOption(
      user,
      storeId,
      groupId,
      optionId,
      'store_catalog.manage',
      context,
    );
    if (dto.ingredientId) {
      await this.assertIngredientInStore(storeId, dto.ingredientId);
    }
    const nextMaxQuantity = dto.maxQuantity ?? option.max_quantity;
    this.validateOptionQuantity(group, nextMaxQuantity, false);

    const data: Prisma.customization_optionsUncheckedUpdateInput = {};
    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};
    if (dto.ingredientId !== undefined) {
      data.ingredient_id = dto.ingredientId;
      before.ingredientId = option.ingredient_id;
      after.ingredientId = dto.ingredientId;
    }
    if (dto.name !== undefined) {
      data.name = dto.name.trim();
      before.name = option.name;
      after.name = data.name;
    }
    if (dto.description !== undefined) {
      data.description = dto.description.trim() || null;
      before.description = option.description;
      after.description = data.description;
    }
    if (dto.imageUrl !== undefined) {
      data.image_url = dto.imageUrl;
      before.imageUrl = option.image_url;
      after.imageUrl = dto.imageUrl;
    }
    if (dto.priceDeltaCents !== undefined) {
      data.price_delta_cents = BigInt(dto.priceDeltaCents);
      before.priceDeltaCents = cents(option.price_delta_cents);
      after.priceDeltaCents = dto.priceDeltaCents;
    }
    if (dto.portionMl !== undefined) {
      data.portion_ml = dto.portionMl;
      before.portionMl = option.portion_ml;
      after.portionMl = dto.portionMl;
    }
    if (dto.maxQuantity !== undefined) {
      data.max_quantity = dto.maxQuantity;
      before.maxQuantity = option.max_quantity;
      after.maxQuantity = dto.maxQuantity;
    }
    if (dto.isDefault !== undefined) {
      data.is_default = dto.isDefault;
      before.isDefault = option.is_default;
      after.isDefault = dto.isDefault;
    }
    if (dto.isActive !== undefined) {
      data.is_active = dto.isActive;
      before.isActive = option.is_active;
      after.isActive = dto.isActive;
    }
    if (dto.sortOrder !== undefined) {
      data.sort_order = dto.sortOrder;
      before.sortOrder = option.sort_order;
      after.sortOrder = dto.sortOrder;
    }
    if (Object.keys(data).length === 0) {
      throw new BadRequestException('Informe ao menos um campo para atualizar.');
    }

    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        const result = await tx.customization_options.update({
          where: { id: option.id },
          data,
        });
        await this.auditService.log({
          client: tx,
          actorUserId: user.id,
          storeId,
          action: 'store.customization_option_updated',
          entityType: 'customization_option',
          entityId: option.id,
          ipAddress: context.ip ?? null,
          userAgent: context.userAgent ?? null,
          beforeData: before,
          afterData: after,
        });
        return result;
      });
      return this.mapOption(updated);
    } catch (error) {
      this.rethrowPrismaError(error, 'Já existe uma opção com este nome neste grupo.');
    }
  }

  async deleteOption(
    user: AuthenticatedUser,
    storeId: string,
    groupId: string,
    optionId: string,
    context: AccessAuditContext,
  ) {
    await this.findGroup(user, storeId, groupId, 'store_catalog.manage', context);
    const option = await this.findOption(
      user,
      storeId,
      groupId,
      optionId,
      'store_catalog.manage',
      context,
    );
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.customization_options.delete({ where: { id: option.id } });
        await this.auditService.log({
          client: tx,
          actorUserId: user.id,
          storeId,
          action: 'store.customization_option_deleted',
          entityType: 'customization_option',
          entityId: option.id,
          ipAddress: context.ip ?? null,
          userAgent: context.userAgent ?? null,
          beforeData: this.optionAuditData(option),
        });
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
        throw new ConflictException(
          'Opção em uso por pedidos não pode ser excluída. Desative-a para ocultá-la do cardápio.',
        );
      }
      this.rethrowPrismaError(error, 'Não foi possível excluir a opção.');
    }
    return { id: option.id, deleted: true };
  }

  // -------------------- Grupos vinculados ao produto e limites por tamanho --------------------

  async listProductCustomizationGroups(
    user: AuthenticatedUser,
    storeId: string,
    productId: string,
    context: AccessAuditContext,
  ) {
    const product = await this.findStoreProduct(
      user,
      storeId,
      productId,
      'store_catalog.view',
      context,
    );
    const attachments = await this.prisma.product_customization_groups.findMany({
      where: { product_id: product.id, store_id: storeId },
      orderBy: [{ sort_order: 'asc' }, { created_at: 'asc' }],
      include: {
        customization_groups: { include: CUSTOMIZATION_GROUP_INCLUDE },
      },
    });
    return {
      items: attachments.map((attachment) => ({
        id: attachment.id,
        storeId: attachment.store_id,
        productId: attachment.product_id,
        customizationGroupId: attachment.customization_group_id,
        sortOrder: attachment.sort_order,
        isActive: attachment.is_active,
        group: this.mapGroup(attachment.customization_groups),
        createdAt: attachment.created_at,
        updatedAt: attachment.updated_at,
      })),
    };
  }

  async attachCustomizationGroup(
    user: AuthenticatedUser,
    storeId: string,
    productId: string,
    dto: AttachCustomizationGroupDto,
    context: AccessAuditContext,
  ) {
    const product = await this.findStoreProduct(
      user,
      storeId,
      productId,
      'store_catalog.manage',
      context,
    );
    const group = await this.prisma.customization_groups.findUnique({
      where: { id: dto.customizationGroupId },
      select: { id: true, store_id: true, name: true, slug: true },
    });
    if (!group) throw new NotFoundException('Grupo de personalização não encontrado.');
    await this.storeAccess.assertResourceInStore(
      user,
      storeId,
      group.store_id,
      'store_catalog.manage',
      context,
    );
    const existing = await this.prisma.product_customization_groups.findUnique({
      where: {
        product_id_customization_group_id: {
          product_id: product.id,
          customization_group_id: group.id,
        },
      },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('Este grupo de personalização já está vinculado ao produto.');
    }

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const attachment = await tx.product_customization_groups.create({
          data: {
            store_id: storeId,
            product_id: product.id,
            customization_group_id: group.id,
            sort_order: dto.sortOrder ?? 0,
            is_active: dto.isActive ?? true,
          },
        });
        await this.auditService.log({
          client: tx,
          actorUserId: user.id,
          storeId,
          action: 'store.product_customization_group_attached',
          entityType: 'product_customization_group',
          entityId: attachment.id,
          ipAddress: context.ip ?? null,
          userAgent: context.userAgent ?? null,
          afterData: {
            productId: attachment.product_id,
            customizationGroupId: attachment.customization_group_id,
            sortOrder: attachment.sort_order,
            isActive: attachment.is_active,
          },
        });
        return attachment;
      });
      return {
        id: created.id,
        storeId: created.store_id,
        productId: created.product_id,
        customizationGroupId: created.customization_group_id,
        sortOrder: created.sort_order,
        isActive: created.is_active,
        createdAt: created.created_at,
        updatedAt: created.updated_at,
      };
    } catch (error) {
      this.rethrowPrismaError(error, 'Este grupo de personalização já está vinculado ao produto.');
    }
  }

  async updateProductCustomizationGroup(
    user: AuthenticatedUser,
    storeId: string,
    productId: string,
    attachmentId: string,
    dto: UpdateProductCustomizationGroupDto,
    context: AccessAuditContext,
  ) {
    await this.findStoreProduct(user, storeId, productId, 'store_catalog.manage', context);
    const attachment = await this.findAttachment(
      user,
      storeId,
      productId,
      attachmentId,
      'store_catalog.manage',
      context,
    );
    const data: Prisma.product_customization_groupsUncheckedUpdateInput = {};
    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};
    if (dto.sortOrder !== undefined) {
      data.sort_order = dto.sortOrder;
      before.sortOrder = attachment.sort_order;
      after.sortOrder = dto.sortOrder;
    }
    if (dto.isActive !== undefined) {
      data.is_active = dto.isActive;
      before.isActive = attachment.is_active;
      after.isActive = dto.isActive;
    }
    if (Object.keys(data).length === 0) {
      throw new BadRequestException('Informe ao menos um campo para atualizar.');
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.product_customization_groups.update({
        where: { id: attachment.id },
        data,
      });
      await this.auditService.log({
        client: tx,
        actorUserId: user.id,
        storeId,
        action: 'store.product_customization_group_updated',
        entityType: 'product_customization_group',
        entityId: attachment.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        beforeData: before,
        afterData: after,
      });
      return result;
    });
    return {
      id: updated.id,
      storeId: updated.store_id,
      productId: updated.product_id,
      customizationGroupId: updated.customization_group_id,
      sortOrder: updated.sort_order,
      isActive: updated.is_active,
      createdAt: updated.created_at,
      updatedAt: updated.updated_at,
    };
  }

  async detachCustomizationGroup(
    user: AuthenticatedUser,
    storeId: string,
    productId: string,
    attachmentId: string,
    context: AccessAuditContext,
  ) {
    await this.findStoreProduct(user, storeId, productId, 'store_catalog.manage', context);
    const attachment = await this.findAttachment(
      user,
      storeId,
      productId,
      attachmentId,
      'store_catalog.manage',
      context,
    );
    await this.prisma.$transaction(async (tx) => {
      const sizes = await tx.product_sizes.findMany({
        where: { product_id: productId, store_id: storeId },
        select: { id: true },
      });
      if (sizes.length > 0) {
        await tx.product_size_customization_limits.deleteMany({
          where: {
            store_id: storeId,
            customization_group_id: attachment.customization_group_id,
            product_size_id: { in: sizes.map((size) => size.id) },
          },
        });
      }
      await tx.product_customization_groups.delete({ where: { id: attachment.id } });
      await this.auditService.log({
        client: tx,
        actorUserId: user.id,
        storeId,
        action: 'store.product_customization_group_detached',
        entityType: 'product_customization_group',
        entityId: attachment.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        beforeData: {
          productId: attachment.product_id,
          customizationGroupId: attachment.customization_group_id,
        },
      });
    });
    return { id: attachment.id, detached: true };
  }

  async listSizeLimits(
    user: AuthenticatedUser,
    storeId: string,
    productId: string,
    context: AccessAuditContext,
  ) {
    const product = await this.findStoreProduct(
      user,
      storeId,
      productId,
      'store_catalog.view',
      context,
    );
    const sizes = await this.prisma.product_sizes.findMany({
      where: { product_id: product.id, store_id: storeId },
      select: { id: true },
    });
    const sizeIds = sizes.map((size) => size.id);
    if (sizeIds.length === 0) return { items: [] };
    const limits = await this.prisma.product_size_customization_limits.findMany({
      where: { store_id: storeId, product_size_id: { in: sizeIds } },
      orderBy: [{ created_at: 'asc' }],
    });
    return { items: limits.map((limit) => this.mapSizeLimit(limit)) };
  }

  async upsertSizeLimit(
    user: AuthenticatedUser,
    storeId: string,
    productId: string,
    sizeId: string,
    groupId: string,
    dto: UpsertSizeCustomizationLimitDto,
    context: AccessAuditContext,
  ) {
    await this.findStoreProduct(user, storeId, productId, 'store_catalog.manage', context);
    const size = await this.findProductSize(
      user,
      storeId,
      productId,
      sizeId,
      'store_catalog.manage',
      context,
    );
    const group = await this.prisma.customization_groups.findUnique({
      where: { id: groupId },
      select: {
        id: true,
        store_id: true,
        selection_type: true,
        min_selections: true,
        max_selections: true,
      },
    });
    if (!group) throw new NotFoundException('Grupo de personalização não encontrado.');
    await this.storeAccess.assertResourceInStore(
      user,
      storeId,
      group.store_id,
      'store_catalog.manage',
      context,
    );
    const attachment = await this.prisma.product_customization_groups.findUnique({
      where: {
        product_id_customization_group_id: {
          product_id: productId,
          customization_group_id: group.id,
        },
      },
      select: { id: true },
    });
    if (!attachment) {
      throw new BadRequestException(
        'Grupo de personalização não está vinculado a este produto.',
      );
    }

    const existing = await this.prisma.product_size_customization_limits.findUnique({
      where: {
        product_size_id_customization_group_id: {
          product_size_id: size.id,
          customization_group_id: group.id,
        },
      },
    });
    const minSelections =
      dto.minSelections !== undefined ? dto.minSelections : (existing?.min_selections ?? null);
    const maxSelections =
      dto.maxSelections !== undefined ? dto.maxSelections : (existing?.max_selections ?? null);
    const isAvailable = dto.isAvailable ?? existing?.is_available ?? true;

    if (minSelections !== null && minSelections < 0) {
      throw new BadRequestException('minSelections não pode ser negativo.');
    }
    if (maxSelections !== null && maxSelections < 1) {
      throw new BadRequestException('maxSelections deve ser maior que zero.');
    }
    if (minSelections !== null && maxSelections !== null && maxSelections < minSelections) {
      throw new BadRequestException('maxSelections deve ser maior ou igual a minSelections.');
    }
    if (group.selection_type === 'single' && maxSelections !== null && maxSelections > 1) {
      throw new BadRequestException('Grupo de seleção única aceita no máximo 1 seleção.');
    }
    if (
      group.max_selections !== null &&
      maxSelections !== null &&
      maxSelections > group.max_selections
    ) {
      throw new BadRequestException(
        `maxSelections não pode exceder o limite do grupo (${group.max_selections}).`,
      );
    }

    const saved = await this.prisma.$transaction(async (tx) => {
      const result = existing
        ? await tx.product_size_customization_limits.update({
            where: { id: existing.id },
            data: {
              min_selections: minSelections,
              max_selections: maxSelections,
              is_available: isAvailable,
            },
          })
        : await tx.product_size_customization_limits.create({
            data: {
              store_id: storeId,
              product_size_id: size.id,
              customization_group_id: group.id,
              min_selections: minSelections,
              max_selections: maxSelections,
              is_available: isAvailable,
            },
          });
      await this.auditService.log({
        client: tx,
        actorUserId: user.id,
        storeId,
        action: 'store.product_size_limit_upserted',
        entityType: 'product_size_customization_limit',
        entityId: result.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        beforeData: existing
          ? {
              minSelections: existing.min_selections,
              maxSelections: existing.max_selections,
              isAvailable: existing.is_available,
            }
          : undefined,
        afterData: { minSelections, maxSelections, isAvailable },
      });
      return result;
    });
    return this.mapSizeLimit(saved);
  }

  async deleteSizeLimit(
    user: AuthenticatedUser,
    storeId: string,
    productId: string,
    sizeId: string,
    groupId: string,
    context: AccessAuditContext,
  ) {
    await this.findStoreProduct(user, storeId, productId, 'store_catalog.manage', context);
    const size = await this.findProductSize(
      user,
      storeId,
      productId,
      sizeId,
      'store_catalog.manage',
      context,
    );
    const limit = await this.prisma.product_size_customization_limits.findUnique({
      where: {
        product_size_id_customization_group_id: {
          product_size_id: size.id,
          customization_group_id: groupId,
        },
      },
    });
    if (!limit) throw new NotFoundException('Limite de personalização não encontrado.');
    await this.storeAccess.assertResourceInStore(
      user,
      storeId,
      limit.store_id,
      'store_catalog.manage',
      context,
    );
    await this.prisma.$transaction(async (tx) => {
      await tx.product_size_customization_limits.delete({ where: { id: limit.id } });
      await this.auditService.log({
        client: tx,
        actorUserId: user.id,
        storeId,
        action: 'store.product_size_limit_deleted',
        entityType: 'product_size_customization_limit',
        entityId: limit.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        beforeData: {
          productSizeId: limit.product_size_id,
          customizationGroupId: limit.customization_group_id,
          minSelections: limit.min_selections,
          maxSelections: limit.max_selections,
        },
      });
    });
    return { productSizeId: size.id, customizationGroupId: groupId, deleted: true };
  }

  // -------------------- Helpers de busca e validação --------------------

  private async findStoreProduct(
    user: AuthenticatedUser,
    storeId: string,
    productId: string,
    permission: string,
    context: AccessAuditContext,
  ) {
    const product = await this.prisma.products.findUnique({ where: { id: productId } });
    if (!product || product.deleted_at !== null) {
      throw new NotFoundException('Produto não encontrado.');
    }
    await this.storeAccess.assertResourceInStore(
      user,
      storeId,
      product.store_id,
      permission,
      context,
    );
    return product;
  }

  private async findProductSize(
    user: AuthenticatedUser,
    storeId: string,
    productId: string,
    sizeId: string,
    permission: string,
    context: AccessAuditContext,
  ) {
    const size = await this.prisma.product_sizes.findUnique({ where: { id: sizeId } });
    if (!size) throw new NotFoundException('Tamanho não encontrado.');
    await this.storeAccess.assertResourceInStore(user, storeId, size.store_id, permission, context);
    if (size.product_id !== productId) {
      throw new NotFoundException('Tamanho não encontrado para este produto.');
    }
    return size;
  }

  private async findProductVariant(
    user: AuthenticatedUser,
    storeId: string,
    productId: string,
    variantId: string,
    permission: string,
    context: AccessAuditContext,
  ) {
    const variant = await this.prisma.product_variants.findUnique({ where: { id: variantId } });
    if (!variant) throw new NotFoundException('Variação não encontrada.');
    await this.storeAccess.assertResourceInStore(
      user,
      storeId,
      variant.store_id,
      permission,
      context,
    );
    if (variant.product_id !== productId) {
      throw new NotFoundException('Variação não encontrada para este produto.');
    }
    return variant;
  }

  private async findProductIngredient(
    user: AuthenticatedUser,
    storeId: string,
    productId: string,
    linkId: string,
    permission: string,
    context: AccessAuditContext,
  ) {
    const link = await this.prisma.product_ingredients.findUnique({
      where: { id: linkId },
      include: PRODUCT_INGREDIENT_INCLUDE,
    });
    if (!link) throw new NotFoundException('Ingrediente vinculado não encontrado.');
    await this.storeAccess.assertResourceInStore(user, storeId, link.store_id, permission, context);
    if (link.product_id !== productId) {
      throw new NotFoundException('Ingrediente vinculado não encontrado para este produto.');
    }
    return link;
  }

  private async findStep(
    user: AuthenticatedUser,
    storeId: string,
    stepId: string,
    permission: string,
    context: AccessAuditContext,
  ) {
    const step = await this.prisma.customization_steps.findUnique({ where: { id: stepId } });
    if (!step) throw new NotFoundException('Etapa de personalização não encontrada.');
    await this.storeAccess.assertResourceInStore(user, storeId, step.store_id, permission, context);
    return step;
  }

  private async findGroup(
    user: AuthenticatedUser,
    storeId: string,
    groupId: string,
    permission: string,
    context: AccessAuditContext,
  ) {
    const group = await this.prisma.customization_groups.findUnique({
      where: { id: groupId },
      include: CUSTOMIZATION_GROUP_INCLUDE,
    });
    if (!group) throw new NotFoundException('Grupo de personalização não encontrado.');
    await this.storeAccess.assertResourceInStore(
      user,
      storeId,
      group.store_id,
      permission,
      context,
    );
    return group;
  }

  private async findOption(
    user: AuthenticatedUser,
    storeId: string,
    groupId: string,
    optionId: string,
    permission: string,
    context: AccessAuditContext,
  ) {
    const option = await this.prisma.customization_options.findUnique({ where: { id: optionId } });
    if (!option) throw new NotFoundException('Opção de personalização não encontrada.');
    await this.storeAccess.assertResourceInStore(
      user,
      storeId,
      option.store_id,
      permission,
      context,
    );
    if (option.group_id !== groupId) {
      throw new NotFoundException('Opção de personalização não encontrada para este grupo.');
    }
    return option;
  }

  private async findAttachment(
    user: AuthenticatedUser,
    storeId: string,
    productId: string,
    attachmentId: string,
    permission: string,
    context: AccessAuditContext,
  ) {
    const attachment = await this.prisma.product_customization_groups.findUnique({
      where: { id: attachmentId },
    });
    if (!attachment) throw new NotFoundException('Vínculo de grupo de personalização não encontrado.');
    await this.storeAccess.assertResourceInStore(
      user,
      storeId,
      attachment.store_id,
      permission,
      context,
    );
    if (attachment.product_id !== productId) {
      throw new NotFoundException('Vínculo de grupo de personalização não encontrado para este produto.');
    }
    return attachment;
  }

  private async assertIngredientInStore(storeId: string, ingredientId: string): Promise<void> {
    const ingredient = await this.prisma.ingredients.findUnique({
      where: { id: ingredientId },
      select: { store_id: true, deleted_at: true },
    });
    if (!ingredient || ingredient.deleted_at !== null || ingredient.store_id !== storeId) {
      throw new BadRequestException('Ingrediente não pertence à loja informada.');
    }
  }

  private validateGroupRules(input: {
    selectionType: 'single' | 'multiple';
    minSelections: number;
    maxSelections: number | null;
    isRequired: boolean;
    allowQuantity: boolean;
    minQuantityPerOption: number;
    maxQuantityPerOption: number;
  }) {
    const { selectionType, minSelections, maxSelections, isRequired } = input;
    const allowQuantity = input.allowQuantity;
    const minQuantityPerOption = input.minQuantityPerOption;
    const maxQuantityPerOption = input.maxQuantityPerOption;

    if (selectionType === 'single' && maxSelections !== 1) {
      throw new BadRequestException('Grupo de seleção única deve permitir exatamente 1 seleção.');
    }
    if (maxSelections !== null && maxSelections < minSelections) {
      throw new BadRequestException('maxSelections deve ser maior ou igual a minSelections.');
    }
    if (isRequired && minSelections < 1) {
      throw new BadRequestException('Grupo obrigatório exige minSelections maior ou igual a 1.');
    }
    if (minQuantityPerOption < 1 || maxQuantityPerOption < minQuantityPerOption) {
      throw new BadRequestException(
        'A quantidade por opção deve ter mínimo maior que zero e máximo maior ou igual ao mínimo.',
      );
    }
    if (!allowQuantity && maxQuantityPerOption !== 1) {
      throw new BadRequestException(
        'Sem quantidade por opção habilitada, maxQuantityPerOption deve ser 1.',
      );
    }
    return {
      selectionType,
      minSelections,
      maxSelections,
      isRequired,
      allowQuantity,
      minQuantityPerOption,
      maxQuantityPerOption,
    };
  }

  private validateOptionQuantity(
    group: { allow_quantity: boolean; max_quantity_per_option: number },
    maxQuantity: number,
    useGroupDefault: boolean,
  ): number {
    if (!group.allow_quantity && maxQuantity > 1) {
      throw new BadRequestException(
        'O grupo não permite quantidade por opção; maxQuantity deve ser 1.',
      );
    }
    if (maxQuantity > group.max_quantity_per_option) {
      if (useGroupDefault) return group.max_quantity_per_option;
      throw new BadRequestException(
        `maxQuantity não pode exceder o limite do grupo (${group.max_quantity_per_option}).`,
      );
    }
    return maxQuantity;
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

  private sizeAuditData(size: {
    name: string;
    volume_ml: number;
    price_cents: bigint;
    compare_at_price_cents: bigint | null;
    is_default: boolean;
    is_active: boolean;
    sort_order: number;
  }) {
    return {
      name: size.name,
      volumeMl: size.volume_ml,
      priceCents: cents(size.price_cents),
      compareAtPriceCents:
        size.compare_at_price_cents === null ? null : cents(size.compare_at_price_cents),
      isDefault: size.is_default,
      isActive: size.is_active,
      sortOrder: size.sort_order,
    };
  }

  private productVariantAuditData(variant: {
    name: string;
    sku: string | null;
    price_delta_cents: bigint;
    is_active: boolean;
    sort_order: number;
  }) {
    return {
      name: variant.name,
      sku: variant.sku,
      priceDeltaCents: cents(variant.price_delta_cents),
      isActive: variant.is_active,
      sortOrder: variant.sort_order,
    };
  }

  private groupAuditData(group: {
    name: string;
    slug: string;
    step_id: string;
    selection_type: string;
    min_selections: number;
    max_selections: number | null;
    is_required: boolean;
    allow_quantity: boolean;
    min_quantity_per_option: number;
    max_quantity_per_option: number;
    sort_order: number;
    is_active: boolean;
  }) {
    return {
      name: group.name,
      slug: group.slug,
      stepId: group.step_id,
      selectionType: group.selection_type,
      minSelections: group.min_selections,
      maxSelections: group.max_selections,
      isRequired: group.is_required,
      allowQuantity: group.allow_quantity,
      minQuantityPerOption: group.min_quantity_per_option,
      maxQuantityPerOption: group.max_quantity_per_option,
      sortOrder: group.sort_order,
      isActive: group.is_active,
    };
  }

  private optionAuditData(option: {
    name: string;
    group_id: string;
    ingredient_id: string | null;
    price_delta_cents: bigint;
    portion_ml: number | null;
    max_quantity: number;
    is_default: boolean;
    is_active: boolean;
    sort_order: number;
  }) {
    return {
      name: option.name,
      groupId: option.group_id,
      ingredientId: option.ingredient_id,
      priceDeltaCents: cents(option.price_delta_cents),
      portionMl: option.portion_ml,
      maxQuantity: option.max_quantity,
      isDefault: option.is_default,
      isActive: option.is_active,
      sortOrder: option.sort_order,
    };
  }

  private mapSize(size: {
    id: string;
    store_id: string;
    product_id: string;
    name: string;
    volume_ml: number;
    price_cents: bigint;
    compare_at_price_cents: bigint | null;
    is_default: boolean;
    is_active: boolean;
    sort_order: number;
    created_at: Date;
    updated_at: Date;
  }) {
    return {
      id: size.id,
      storeId: size.store_id,
      productId: size.product_id,
      name: size.name,
      volumeMl: size.volume_ml,
      priceCents: cents(size.price_cents),
      compareAtPriceCents:
        size.compare_at_price_cents === null ? null : cents(size.compare_at_price_cents),
      isDefault: size.is_default,
      isActive: size.is_active,
      sortOrder: size.sort_order,
      createdAt: size.created_at,
      updatedAt: size.updated_at,
    };
  }

  private mapProductVariant(variant: {
    id: string;
    store_id: string;
    product_id: string;
    name: string;
    sku: string | null;
    price_delta_cents: bigint;
    is_active: boolean;
    sort_order: number;
    created_at: Date;
    updated_at: Date;
  }) {
    return {
      id: variant.id,
      storeId: variant.store_id,
      productId: variant.product_id,
      name: variant.name,
      sku: variant.sku,
      priceDeltaCents: cents(variant.price_delta_cents),
      isActive: variant.is_active,
      sortOrder: variant.sort_order,
      createdAt: variant.created_at,
      updatedAt: variant.updated_at,
    };
  }

  private mapProductIngredient(link: ProductIngredientWithRelations) {
    return {
      id: link.id,
      storeId: link.store_id,
      productId: link.product_id,
      ingredientId: link.ingredient_id,
      isDefault: link.is_default,
      isAvailable: link.is_available,
      extraPriceCents: cents(link.extra_price_cents),
      maxQuantity: link.max_quantity,
      sortOrder: link.sort_order,
      ingredient: {
        id: link.ingredients.id,
        name: link.ingredients.name,
        slug: link.ingredients.slug,
        description: link.ingredients.description,
        imageUrl: link.ingredients.image_url,
        allergens: link.ingredients.allergens,
        isActive: link.ingredients.is_active,
        isAvailable: link.ingredients.is_available,
        category: {
          id: link.ingredients.ingredient_categories.id,
          slug: link.ingredients.ingredient_categories.slug,
          name: link.ingredients.ingredient_categories.name,
        },
        variants: link.ingredients.ingredient_variants.map((variant) => ({
          id: variant.id,
          variantKey: variant.variant_key,
          name: variant.name,
          priceDeltaCents: cents(variant.price_delta_cents),
          textureFile: variant.texture_file,
          isActive: variant.is_active,
          isAvailable: variant.is_available,
          sortOrder: variant.sort_order,
        })),
      },
      createdAt: link.created_at,
      updatedAt: link.updated_at,
    };
  }

  private mapGroup(group: CustomizationGroupWithRelations) {
    return {
      id: group.id,
      storeId: group.store_id,
      stepId: group.step_id,
      step: {
        id: group.customization_steps.id,
        name: group.customization_steps.name,
        sortOrder: group.customization_steps.sort_order,
      },
      name: group.name,
      slug: group.slug,
      description: group.description,
      selectionType: group.selection_type,
      minSelections: group.min_selections,
      maxSelections: group.max_selections,
      isRequired: group.is_required,
      allowQuantity: group.allow_quantity,
      minQuantityPerOption: group.min_quantity_per_option,
      maxQuantityPerOption: group.max_quantity_per_option,
      sortOrder: group.sort_order,
      isActive: group.is_active,
      options: group.customization_options.map((option) => this.mapOption(option)),
      createdAt: group.created_at,
      updatedAt: group.updated_at,
    };
  }

  private mapOption(option: {
    id: string;
    store_id: string;
    group_id: string;
    ingredient_id: string | null;
    name: string;
    description: string | null;
    image_url: string | null;
    price_delta_cents: bigint;
    portion_ml: number | null;
    max_quantity: number;
    is_default: boolean;
    is_active: boolean;
    sort_order: number;
    created_at: Date;
    updated_at: Date;
  }) {
    return {
      id: option.id,
      storeId: option.store_id,
      groupId: option.group_id,
      ingredientId: option.ingredient_id,
      name: option.name,
      description: option.description,
      imageUrl: option.image_url,
      priceDeltaCents: cents(option.price_delta_cents),
      portionMl: option.portion_ml,
      maxQuantity: option.max_quantity,
      isDefault: option.is_default,
      isActive: option.is_active,
      sortOrder: option.sort_order,
      createdAt: option.created_at,
      updatedAt: option.updated_at,
    };
  }

  private mapSizeLimit(limit: {
    id: string;
    store_id: string;
    product_size_id: string;
    customization_group_id: string;
    min_selections: number | null;
    max_selections: number | null;
    is_available: boolean;
    created_at: Date;
    updated_at: Date;
  }) {
    return {
      id: limit.id,
      storeId: limit.store_id,
      productSizeId: limit.product_size_id,
      customizationGroupId: limit.customization_group_id,
      minSelections: limit.min_selections,
      maxSelections: limit.max_selections,
      isAvailable: limit.is_available,
      createdAt: limit.created_at,
      updatedAt: limit.updated_at,
    };
  }
}
