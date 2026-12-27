import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { AccessAuditContext, StoreAccessService } from '../access-control/store-access.service';
import {
  DEFAULT_STORE_EMPLOYEE_PERMISSIONS,
  isAdminOnlyStorePermission,
  isStorePermission,
} from '../../common/permissions.constants';
import { hashPassword } from '../../common/utils/password.util';
import { normalizeEmail, normalizePhone } from '../../common/utils/request.util';
import {
  AddStoreMemberDto,
  CreateStoreRoleDto,
  InviteStoreCourierDto,
  InviteStoreMemberDto,
  RegisterStoreEmployeeDto,
  StoreActivityQueryDto,
  UpdateMemberPermissionsDto,
  UpdateStoreCourierStatusDto,
  UpdateStoreMemberDto,
  UpdateStoreRoleDto,
} from './dto/store-team.dto';
import {
  CreateProductDto,
  OrderTransitionDto,
  UpdateProductDto,
} from './dto/product.dto';

function cents(value: bigint | number | null | undefined): number {
  return value === null || value === undefined ? 0 : Number(value);
}

@Injectable()
export class StorePanelService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly storeAccess: StoreAccessService,
  ) {}

  async getPanel(storeId: string) {
    const store = await this.prisma.stores.findUnique({
      where: { id: storeId },
      select: { id: true, name: true, slug: true, status: true, is_enabled: true },
    });
    if (!store) throw new NotFoundException('Loja não encontrada.');

    const [ordersCount, productsCount, membersCount, couriersCount] = await Promise.all([
      this.prisma.orders.count({ where: { store_id: storeId } }),
      this.prisma.products.count({ where: { store_id: storeId, deleted_at: null } }),
      this.prisma.store_members.count({ where: { store_id: storeId, status: 'active' } }),
      this.prisma.store_couriers.count({ where: { store_id: storeId, status: 'active' } }),
    ]);

    return {
      store: {
        id: store.id,
        name: store.name,
        slug: store.slug,
        status: store.status,
        isEnabled: store.is_enabled,
      },
      counts: {
        orders: ordersCount,
        products: productsCount,
        activeMembers: membersCount,
        activeCouriers: couriersCount,
      },
    };
  }

  // -------------------- Pedidos --------------------

  async listOrders(storeId: string) {
    const orders = await this.prisma.orders.findMany({
      where: { store_id: storeId },
      orderBy: { created_at: 'desc' },
      take: 100,
      select: {
        id: true,
        order_code: true,
        store_id: true,
        customer_id: true,
        status: true,
        fulfillment_type: true,
        payment_method: true,
        subtotal_cents: true,
        discount_cents: true,
        delivery_fee_cents: true,
        total_cents: true,
        created_at: true,
        updated_at: true,
      },
    });
    return {
      items: orders.map((order) => ({
        id: order.id,
        orderCode: order.order_code,
        storeId: order.store_id,
        customerId: order.customer_id,
        status: order.status,
        fulfillmentType: order.fulfillment_type,
        paymentMethod: order.payment_method,
        subtotalCents: cents(order.subtotal_cents),
        discountCents: cents(order.discount_cents),
        deliveryFeeCents: cents(order.delivery_fee_cents),
        totalCents: cents(order.total_cents),
        createdAt: order.created_at,
        updatedAt: order.updated_at,
      })),
    };
  }

  async getOrder(
    user: AuthenticatedUser,
    storeId: string,
    orderId: string,
    context: AccessAuditContext,
  ) {
    const order = await this.findStoreOrder(user, storeId, orderId, 'store_orders.view', context);
    const full = await this.prisma.orders.findUniqueOrThrow({
      where: { id: order.id },
      include: {
        order_items: {
          orderBy: { created_at: 'asc' },
        },
        order_status_history: {
          orderBy: { created_at: 'asc' },
        },
      },
    });

    return {
      id: full.id,
      orderCode: full.order_code,
      storeId: full.store_id,
      customerId: full.customer_id,
      status: full.status,
      fulfillmentType: full.fulfillment_type,
      paymentMethod: full.payment_method,
      subtotalCents: cents(full.subtotal_cents),
      discountCents: cents(full.discount_cents),
      deliveryFeeCents: cents(full.delivery_fee_cents),
      totalCents: cents(full.total_cents),
      customerNotes: full.customer_notes,
      storeNotes: full.store_notes,
      createdAt: full.created_at,
      updatedAt: full.updated_at,
      items: full.order_items.map((item) => ({
        id: item.id,
        productId: item.product_id,
        productName: item.product_name,
        quantity: item.quantity,
        unitTotalCents: cents(item.unit_total_cents),
        lineTotalCents: cents(item.line_total_cents),
      })),
      history: full.order_status_history.map((entry) => ({
        id: entry.id,
        fromStatus: entry.from_status,
        toStatus: entry.to_status,
        changedByUserId: entry.changed_by_user_id,
        reason: entry.reason,
        createdAt: entry.created_at,
      })),
    };
  }

  async acceptOrder(
    user: AuthenticatedUser,
    storeId: string,
    orderId: string,
    dto: OrderTransitionDto,
    context: AccessAuditContext,
  ) {
    return this.transitionOrder(
      user,
      storeId,
      orderId,
      'received',
      'accepted',
      'store_orders.accept',
      { accepted_at: new Date() },
      dto.reason,
      context,
    );
  }

  async prepareOrder(
    user: AuthenticatedUser,
    storeId: string,
    orderId: string,
    dto: OrderTransitionDto,
    context: AccessAuditContext,
  ) {
    return this.transitionOrder(
      user,
      storeId,
      orderId,
      'accepted',
      'preparing',
      'store_orders.prepare',
      {},
      dto.reason,
      context,
    );
  }

  async readyOrder(
    user: AuthenticatedUser,
    storeId: string,
    orderId: string,
    dto: OrderTransitionDto,
    context: AccessAuditContext,
  ) {
    return this.transitionOrder(
      user,
      storeId,
      orderId,
      'preparing',
      'ready',
      'store_orders.ready',
      { ready_at: new Date() },
      dto.reason,
      context,
    );
  }

  private async transitionOrder(
    user: AuthenticatedUser,
    storeId: string,
    orderId: string,
    fromStatus: 'received' | 'accepted' | 'preparing',
    toStatus: 'accepted' | 'preparing' | 'ready',
    permission: string,
    extraData: Prisma.ordersUpdateInput,
    reason: string | undefined,
    context: AccessAuditContext,
  ) {
    const order = await this.findStoreOrder(user, storeId, orderId, permission, context);
    if (order.status !== fromStatus) {
      throw new BadRequestException(
        `Transição inválida: o pedido está em '${order.status}' e não pode ir para '${toStatus}'.`,
      );
    }

    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.orders.update({
        where: { id: order.id },
        data: { ...extraData, status: toStatus },
      });
      await tx.order_status_history.create({
        data: {
          order_id: order.id,
          store_id: storeId,
          from_status: fromStatus,
          to_status: toStatus,
          changed_by_user_id: user.id,
          reason: reason?.trim() || null,
        },
      });
      await this.auditService.log({
        client: tx,
        actorUserId: user.id,
        storeId,
        action: 'order.status_updated',
        entityType: 'order',
        entityId: order.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        beforeData: { status: fromStatus },
        afterData: { status: toStatus },
        metadata: {
          permission,
          reason: reason?.trim() || null,
          changedAt: now.toISOString(),
        },
      });
      return result;
    });

    return {
      id: updated.id,
      orderCode: updated.order_code,
      storeId: updated.store_id,
      status: updated.status,
      updatedAt: updated.updated_at,
    };
  }

  private async findStoreOrder(
    user: AuthenticatedUser,
    storeId: string,
    orderId: string,
    permission: string,
    context: AccessAuditContext,
  ) {
    const order = await this.prisma.orders.findUnique({
      where: { id: orderId },
      select: { id: true, store_id: true, order_code: true, status: true },
    });
    if (!order) throw new NotFoundException('Pedido não encontrado.');
    await this.storeAccess.assertResourceInStore(
      user,
      storeId,
      order.store_id,
      permission,
      context,
    );
    return order;
  }

  // -------------------- Produtos --------------------

  async listProducts(storeId: string) {
    const products = await this.prisma.products.findMany({
      where: { store_id: storeId, deleted_at: null },
      orderBy: [{ sort_order: 'asc' }, { name: 'asc' }],
    });
    return { items: products.map((product) => this.mapProduct(product)) };
  }

  async getProduct(
    user: AuthenticatedUser,
    storeId: string,
    productId: string,
    context: AccessAuditContext,
  ) {
    const product = await this.findStoreProduct(user, storeId, productId, 'store_catalog.view', context);
    return this.mapProduct(product);
  }

  async createProduct(
    user: AuthenticatedUser,
    storeId: string,
    dto: CreateProductDto,
    context: AccessAuditContext,
  ) {
    if (dto.categoryId) {
      await this.assertCategoryInStore(storeId, dto.categoryId);
    }

    const existing = await this.prisma.products.findFirst({
      where: { store_id: storeId, slug: dto.slug },
      select: { id: true },
    });
    if (existing) throw new ConflictException('Já existe um produto com este slug nesta loja.');

    const productKind = dto.productKind ?? 'other';
    const strawPolicy =
      productKind === 'acai_tradicional' ? 'never' : productKind === 'vitamina' ? 'required' : 'never';
    const mixStyle =
      productKind === 'acai_tradicional'
        ? 'layered'
        : productKind === 'vitamina'
          ? 'homogeneous'
          : 'not_applicable';

    try {
      const product = await this.prisma.$transaction(async (tx) => {
        const created = await tx.products.create({
          data: {
            store_id: storeId,
            category_id: dto.categoryId ?? null,
            name: dto.name.trim(),
            slug: dto.slug,
            description: dto.description?.trim() || null,
            product_kind: productKind,
            straw_policy: strawPolicy,
            mix_style: mixStyle,
            base_price_cents: BigInt(dto.basePriceCents ?? 0),
            requires_customizer: dto.requiresCustomizer ?? false,
            is_active: dto.isActive ?? true,
            is_available: dto.isAvailable ?? true,
            sort_order: dto.sortOrder ?? 0,
          },
        });
        await this.auditService.log({
          client: tx,
          actorUserId: user.id,
          storeId,
          action: 'store.product_created',
          entityType: 'product',
          entityId: created.id,
          ipAddress: context.ip ?? null,
          userAgent: context.userAgent ?? null,
          afterData: {
            name: created.name,
            slug: created.slug,
            productKind: created.product_kind,
            basePriceCents: cents(created.base_price_cents),
            categoryId: created.category_id,
          },
        });
        return created;
      });
      return this.mapProduct(product);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Já existe um produto com este slug nesta loja.');
      }
      throw error;
    }
  }

  async updateProduct(
    user: AuthenticatedUser,
    storeId: string,
    productId: string,
    dto: UpdateProductDto,
    context: AccessAuditContext,
  ) {
    const product = await this.findStoreProduct(user, storeId, productId, 'store_catalog.manage', context);
    if (dto.categoryId) {
      await this.assertCategoryInStore(storeId, dto.categoryId);
    }

    const data: Prisma.productsUncheckedUpdateInput = {};
    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};

    if (dto.name !== undefined) {
      data.name = dto.name.trim();
      before.name = product.name;
      after.name = data.name;
    }
    if (dto.description !== undefined) {
      data.description = dto.description.trim() || null;
      before.description = product.description;
      after.description = data.description;
    }
    if (dto.productKind !== undefined) {
      data.product_kind = dto.productKind;
      const nextStrawPolicy =
        dto.productKind === 'acai_tradicional'
          ? 'never'
          : dto.productKind === 'vitamina'
            ? 'required'
            : 'never';
      const nextMixStyle =
        dto.productKind === 'acai_tradicional'
          ? 'layered'
          : dto.productKind === 'vitamina'
            ? 'homogeneous'
            : 'not_applicable';
      data.straw_policy = nextStrawPolicy;
      data.mix_style = nextMixStyle;
      before.productKind = product.product_kind;
      before.strawPolicy = product.straw_policy;
      before.mixStyle = product.mix_style;
      after.productKind = dto.productKind;
      after.strawPolicy = nextStrawPolicy;
      after.mixStyle = nextMixStyle;
    }
    if (dto.basePriceCents !== undefined) {
      data.base_price_cents = BigInt(dto.basePriceCents);
      before.basePriceCents = cents(product.base_price_cents);
      after.basePriceCents = dto.basePriceCents;
    }
    if (dto.requiresCustomizer !== undefined) {
      data.requires_customizer = dto.requiresCustomizer;
      before.requiresCustomizer = product.requires_customizer;
      after.requiresCustomizer = dto.requiresCustomizer;
    }
    if (dto.sortOrder !== undefined) {
      data.sort_order = dto.sortOrder;
      before.sortOrder = product.sort_order;
      after.sortOrder = dto.sortOrder;
    }
    if (dto.isActive !== undefined) {
      data.is_active = dto.isActive;
      before.isActive = product.is_active;
      after.isActive = dto.isActive;
    }
    if (dto.isAvailable !== undefined) {
      data.is_available = dto.isAvailable;
      before.isAvailable = product.is_available;
      after.isAvailable = dto.isAvailable;
    }
    if (dto.categoryId !== undefined) {
      data.category_id = dto.categoryId;
      before.categoryId = product.category_id;
      after.categoryId = dto.categoryId;
    }

    if (Object.keys(data).length === 0) {
      throw new BadRequestException('Informe ao menos um campo para atualizar.');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.products.update({ where: { id: product.id }, data });
      await this.auditService.log({
        client: tx,
        actorUserId: user.id,
        storeId,
        action: 'store.product_updated',
        entityType: 'product',
        entityId: product.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        beforeData: before,
        afterData: after,
      });
      return result;
    });
    return this.mapProduct(updated);
  }

  async updateProductAvailability(
    user: AuthenticatedUser,
    storeId: string,
    productId: string,
    isAvailable: boolean,
    context: AccessAuditContext,
  ) {
    const product = await this.findStoreProduct(
      user,
      storeId,
      productId,
      'store_products.availability',
      context,
    );
    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.products.update({
        where: { id: product.id },
        data: { is_available: isAvailable },
      });
      await this.auditService.log({
        client: tx,
        actorUserId: user.id,
        storeId,
        action: 'store.product_availability_updated',
        entityType: 'product',
        entityId: product.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        beforeData: { isAvailable: product.is_available },
        afterData: { isAvailable },
      });
      return result;
    });
    return this.mapProduct(updated);
  }

  async deleteProduct(
    user: AuthenticatedUser,
    storeId: string,
    productId: string,
    context: AccessAuditContext,
  ) {
    const product = await this.findStoreProduct(user, storeId, productId, 'store_catalog.manage', context);
    const deletedAt = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.products.update({
        where: { id: product.id },
        data: { deleted_at: deletedAt, is_active: false, is_available: false },
      });
      await this.auditService.log({
        client: tx,
        actorUserId: user.id,
        storeId,
        action: 'store.product_deleted',
        entityType: 'product',
        entityId: product.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        beforeData: {
          name: product.name,
          slug: product.slug,
          isActive: product.is_active,
          isAvailable: product.is_available,
        },
        afterData: { deletedAt: deletedAt.toISOString() },
      });
    });
    return { id: product.id, deleted: true };
  }

  private async findStoreProduct(
    user: AuthenticatedUser,
    storeId: string,
    productId: string,
    permission: string,
    context: AccessAuditContext,
  ) {
    const product = await this.prisma.products.findUnique({ where: { id: productId } });
    if (!product) throw new NotFoundException('Produto não encontrado.');
    await this.storeAccess.assertResourceInStore(
      user,
      storeId,
      product.store_id,
      permission,
      context,
    );
    if (product.deleted_at !== null) throw new NotFoundException('Produto não encontrado.');
    return product;
  }

  private async assertCategoryInStore(storeId: string, categoryId: string): Promise<void> {
    const category = await this.prisma.product_categories.findUnique({
      where: { id: categoryId },
      select: { store_id: true, deleted_at: true },
    });
    if (!category || category.store_id !== storeId || category.deleted_at !== null) {
      throw new BadRequestException('Categoria não pertence à loja informada.');
    }
  }

  private mapProduct(product: {
    id: string;
    store_id: string;
    category_id: string | null;
    name: string;
    slug: string;
    description: string | null;
    product_kind: string;
    straw_policy: string;
    mix_style: string;
    base_price_cents: bigint;
    requires_customizer: boolean;
    is_active: boolean;
    is_available: boolean;
    sort_order: number;
    created_at: Date;
    updated_at: Date;
  }) {
    return {
      id: product.id,
      storeId: product.store_id,
      categoryId: product.category_id,
      name: product.name,
      slug: product.slug,
      description: product.description,
      productKind: product.product_kind,
      strawPolicy: product.straw_policy,
      mixStyle: product.mix_style,
      basePriceCents: cents(product.base_price_cents),
      requiresCustomizer: product.requires_customizer,
      isActive: product.is_active,
      isAvailable: product.is_available,
      sortOrder: product.sort_order,
      createdAt: product.created_at,
      updatedAt: product.updated_at,
    };
  }

  // -------------------- Equipe e funções --------------------

  async listRoles(storeId: string) {
    const roles = await this.prisma.store_roles.findMany({
      where: { store_id: storeId },
      orderBy: { name: 'asc' },
      include: {
        store_role_permissions: { include: { permissions: true } },
      },
    });
    return {
      items: roles.map((role) => ({
        id: role.id,
        storeId: role.store_id,
        slug: role.slug,
        name: role.name,
        isSystem: role.is_system,
        permissions: role.store_role_permissions
          .map((item) => item.permissions.slug)
          .sort(),
      })),
    };
  }

  async createRole(
    user: AuthenticatedUser,
    storeId: string,
    dto: CreateStoreRoleDto,
    context: AccessAuditContext,
  ) {
    const permissions = await this.resolveStorePermissions(dto.permissions);
    const existing = await this.prisma.store_roles.findUnique({
      where: { store_id_slug: { store_id: storeId, slug: dto.slug } },
      select: { id: true },
    });
    if (existing) throw new ConflictException('Já existe uma função com este slug nesta loja.');

    const role = await this.prisma.$transaction(async (tx) => {
      const created = await tx.store_roles.create({
        data: {
          store_id: storeId,
          slug: dto.slug,
          name: dto.name.trim(),
          is_system: false,
        },
      });
      if (permissions.length > 0) {
        await tx.store_role_permissions.createMany({
          data: permissions.map((permission) => ({
            store_role_id: created.id,
            permission_id: permission.id,
          })),
        });
      }
      await this.auditService.log({
        client: tx,
        actorUserId: user.id,
        storeId,
        action: 'store.role_created',
        entityType: 'store_role',
        entityId: created.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        afterData: {
          slug: created.slug,
          name: created.name,
          permissions: permissions.map((permission) => permission.slug).sort(),
        },
      });
      return created;
    });

    return {
      id: role.id,
      storeId: role.store_id,
      slug: role.slug,
      name: role.name,
      isSystem: role.is_system,
      permissions: permissions.map((permission) => permission.slug).sort(),
    };
  }

  async updateRole(
    user: AuthenticatedUser,
    storeId: string,
    roleId: string,
    dto: UpdateStoreRoleDto,
    context: AccessAuditContext,
  ) {
    const role = await this.prisma.store_roles.findUnique({
      where: { id: roleId },
      include: {
        store_role_permissions: { include: { permissions: true } },
        store_members: { select: { user_id: true } },
      },
    });
    if (!role) throw new NotFoundException('Função não encontrada.');
    await this.storeAccess.assertResourceInStore(
      user,
      storeId,
      role.store_id,
      'store_roles.manage',
      context,
    );

    const store = await this.prisma.stores.findUniqueOrThrow({
      where: { id: storeId },
      select: { owner_user_id: true },
    });
    if (
      store.owner_user_id !== user.id &&
      role.store_members.some((member) => member.user_id === user.id)
    ) {
      throw new ForbiddenException('Você não pode alterar a própria função ou nível de acesso.');
    }

    const beforePermissions = role.store_role_permissions
      .map((item) => item.permissions.slug)
      .sort();
    const nextPermissions = dto.permissions
      ? await this.resolveStorePermissions(dto.permissions)
      : null;

    if (dto.name === undefined && nextPermissions === null) {
      throw new BadRequestException('Informe ao menos um campo para atualizar.');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.store_roles.update({
        where: { id: role.id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        },
      });
      if (nextPermissions !== null) {
        await tx.store_role_permissions.deleteMany({ where: { store_role_id: role.id } });
        if (nextPermissions.length > 0) {
          await tx.store_role_permissions.createMany({
            data: nextPermissions.map((permission) => ({
              store_role_id: role.id,
              permission_id: permission.id,
            })),
          });
        }
      }
      await this.auditService.log({
        client: tx,
        actorUserId: user.id,
        storeId,
        action: 'store.role_updated',
        entityType: 'store_role',
        entityId: role.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        beforeData: {
          name: role.name,
          permissions: beforePermissions,
        },
        afterData: {
          name: result.name,
          permissions: nextPermissions
            ? nextPermissions.map((permission) => permission.slug).sort()
            : beforePermissions,
        },
      });
      return result;
    });

    return {
      id: updated.id,
      storeId: updated.store_id,
      slug: updated.slug,
      name: updated.name,
      isSystem: updated.is_system,
      permissions: nextPermissions
        ? nextPermissions.map((permission) => permission.slug).sort()
        : beforePermissions,
    };
  }

  async listMembers(storeId: string) {
    const members = await this.prisma.store_members.findMany({
      where: { store_id: storeId },
      orderBy: { created_at: 'asc' },
      include: {
        users_store_members_user_idTousers: {
          select: { id: true, full_name: true, email: true, status: true },
        },
        store_roles: { select: { id: true, slug: true, name: true } },
      },
    });
    return {
      items: members.map((member) => ({
        id: member.id,
        storeId: member.store_id,
        userId: member.user_id,
        userName: member.users_store_members_user_idTousers.full_name,
        userEmail: member.users_store_members_user_idTousers.email,
        userStatus: member.users_store_members_user_idTousers.status,
        role: {
          id: member.store_roles.id,
          slug: member.store_roles.slug,
          name: member.store_roles.name,
        },
        status: member.status,
        joinedAt: member.joined_at,
        createdAt: member.created_at,
      })),
    };
  }

  async addMember(
    user: AuthenticatedUser,
    storeId: string,
    dto: AddStoreMemberDto,
    context: AccessAuditContext,
  ) {
    const target = await this.prisma.users.findUnique({
      where: { id: dto.userId },
      select: { id: true, full_name: true, email: true, deleted_at: true },
    });
    if (!target || target.deleted_at !== null) {
      throw new NotFoundException('Usuário não encontrado.');
    }

    const store = await this.prisma.stores.findUniqueOrThrow({
      where: { id: storeId },
      select: {
        id: true,
        name: true,
        owner_user_id: true,
        status: true,
        is_enabled: true,
        deleted_at: true,
      },
    });
    if (store.status !== 'approved' || !store.is_enabled || store.deleted_at !== null) {
      throw new BadRequestException(
        'Somente lojas aprovadas e habilitadas podem vincular funcionários.',
      );
    }
    if (target.id === store.owner_user_id) {
      throw new BadRequestException('O proprietário já administra esta loja.');
    }
    if (target.id === user.id) {
      throw new ForbiddenException('Você não pode vincular a si mesmo.');
    }

    const role = await this.prisma.store_roles.findUnique({
      where: { id: dto.storeRoleId },
      include: { store_role_permissions: { include: { permissions: true } } },
    });
    if (!role) throw new NotFoundException('Função não encontrada.');
    if (role.store_id !== storeId) {
      throw new BadRequestException('A função informada não pertence à loja.');
    }
    this.assertAssignableEmployeePermissions(
      role.store_role_permissions.map((item) => item.permissions.slug),
    );

    const existing = await this.prisma.store_members.findUnique({
      where: { store_id_user_id: { store_id: storeId, user_id: dto.userId } },
      include: { store_roles: { select: { id: true, slug: true } } },
    });

    const employeeGlobalRole = await this.prisma.roles.findUnique({
      where: { slug: 'store_employee' },
    });

    const member = await this.prisma.$transaction(async (tx) => {
      const alreadyActive = existing?.status === 'active';
      if (!alreadyActive && employeeGlobalRole) {
        await tx.user_roles.upsert({
          where: {
            user_id_role_id: { user_id: target.id, role_id: employeeGlobalRole.id },
          },
          update: {},
          create: {
            user_id: target.id,
            role_id: employeeGlobalRole.id,
            granted_by_user_id: user.id,
          },
        });
      }

      const saved = existing
        ? await tx.store_members.update({
            where: { id: existing.id },
            data: {
              store_role_id: role.id,
              ...(alreadyActive
                ? {}
                : { status: 'invited', invited_by_user_id: user.id }),
            },
            include: { store_roles: { select: { id: true, slug: true, name: true } } },
          })
        : await tx.store_members.create({
            data: {
              store_id: storeId,
              user_id: dto.userId,
              store_role_id: role.id,
              status: 'invited',
              invited_by_user_id: user.id,
            },
            include: { store_roles: { select: { id: true, slug: true, name: true } } },
          });

      await this.auditService.log({
        client: tx,
        actorUserId: user.id,
        storeId,
        action: existing ? 'store.member_updated' : 'store.member_invited',
        entityType: 'store_member',
        entityId: saved.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        beforeData: existing
          ? {
              roleId: existing.store_role_id,
              roleSlug: existing.store_roles.slug,
              status: existing.status,
            }
          : undefined,
        afterData: {
          userId: dto.userId,
          roleId: role.id,
          roleSlug: role.slug,
          status: saved.status,
        },
      });

      if (saved.status === 'invited') {
        await this.notificationsService.emitInApp({
          client: tx,
          userId: target.id,
          storeId,
          type: 'store.member_invited',
          title: 'Convite para trabalhar em loja',
          body: `Você foi convidado para atuar na loja "${store.name}".`,
          data: { memberId: saved.id, storeId, storeName: store.name },
        });
      }
      return saved;
    });

    return {
      id: member.id,
      storeId: member.store_id,
      userId: member.user_id,
      role: {
        id: member.store_roles.id,
        slug: member.store_roles.slug,
        name: member.store_roles.name,
      },
      status: member.status,
      joinedAt: member.joined_at,
    };
  }

  async updateMember(
    user: AuthenticatedUser,
    storeId: string,
    memberId: string,
    dto: UpdateStoreMemberDto,
    context: AccessAuditContext,
  ) {
    const member = await this.prisma.store_members.findUnique({
      where: { id: memberId },
      include: { store_roles: { select: { id: true, slug: true } } },
    });
    if (!member) throw new NotFoundException('Membro não encontrado.');
    await this.storeAccess.assertResourceInStore(
      user,
      storeId,
      member.store_id,
      'store_members.manage',
      context,
    );

    if (dto.storeRoleId === undefined && dto.status === undefined) {
      throw new BadRequestException('Informe ao menos um campo para atualizar.');
    }

    const store = await this.prisma.stores.findUniqueOrThrow({
      where: { id: storeId },
      select: { owner_user_id: true },
    });
    if (member.user_id === user.id) {
      throw new ForbiddenException('Você não pode alterar o próprio nível de acesso.');
    }
    if (member.user_id === store.owner_user_id) {
      throw new BadRequestException('O proprietário da loja não pode ser alterado por este fluxo.');
    }

    if (dto.status === 'active') {
      if (member.status === 'invited') {
        throw new BadRequestException(
          'O funcionário precisa aceitar o convite antes de ser ativado.',
        );
      }
      if (member.status === 'removed') {
        throw new BadRequestException(
          'Um funcionário removido precisa receber um novo convite.',
        );
      }
    }
    if (member.status === 'removed' && dto.status && dto.status !== 'removed') {
      throw new BadRequestException(
        'Um funcionário removido precisa receber um novo convite.',
      );
    }
    if (member.status === 'invited' && dto.status && !['invited', 'removed'].includes(dto.status)) {
      throw new BadRequestException(
        'Enquanto o convite estiver pendente, o membro só pode continuar convidado ou ser cancelado.',
      );
    }
    if (dto.status === 'invited' && member.status !== 'invited') {
      throw new BadRequestException('Use o fluxo de convite para reenviar um convite.');
    }

    let nextRole: { id: string; slug: string; name: string } | null = null;
    if (dto.storeRoleId !== undefined) {
      const role = await this.prisma.store_roles.findUnique({
        where: { id: dto.storeRoleId },
        include: { store_role_permissions: { include: { permissions: true } } },
      });
      if (!role) throw new NotFoundException('Função não encontrada.');
      if (role.store_id !== storeId) {
        throw new BadRequestException('A função informada não pertence à loja.');
      }
      this.assertAssignableEmployeePermissions(
        role.store_role_permissions.map((item) => item.permissions.slug),
      );
      nextRole = { id: role.id, slug: role.slug, name: role.name };
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.store_members.update({
        where: { id: member.id },
        data: {
          ...(nextRole ? { store_role_id: nextRole.id } : {}),
          ...(dto.status ? { status: dto.status } : {}),
          ...(dto.status === 'active' && member.joined_at === null
            ? { joined_at: new Date() }
            : {}),
        },
        include: { store_roles: { select: { id: true, slug: true, name: true } } },
      });
      await this.auditService.log({
        client: tx,
        actorUserId: user.id,
        storeId,
        action: 'store.member_updated',
        entityType: 'store_member',
        entityId: member.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        beforeData: {
          roleId: member.store_role_id,
          roleSlug: member.store_roles.slug,
          status: member.status,
        },
        afterData: {
          roleId: saved.store_role_id,
          roleSlug: saved.store_roles.slug,
          status: saved.status,
        },
      });
      return saved;
    });

    return {
      id: updated.id,
      storeId: updated.store_id,
      userId: updated.user_id,
      role: {
        id: updated.store_roles.id,
        slug: updated.store_roles.slug,
        name: updated.store_roles.name,
      },
      status: updated.status,
      joinedAt: updated.joined_at,
    };
  }

  async removeMember(
    user: AuthenticatedUser,
    storeId: string,
    memberId: string,
    context: AccessAuditContext,
  ) {
    const member = await this.prisma.store_members.findUnique({
      where: { id: memberId },
      include: { store_roles: { select: { slug: true } } },
    });
    if (!member) throw new NotFoundException('Membro não encontrado.');
    await this.storeAccess.assertResourceInStore(
      user,
      storeId,
      member.store_id,
      'store_members.manage',
      context,
    );

    const store = await this.prisma.stores.findUniqueOrThrow({
      where: { id: storeId },
      select: { owner_user_id: true },
    });
    if (member.user_id === user.id) {
      throw new ForbiddenException('Você não pode remover o próprio acesso.');
    }
    if (member.user_id === store.owner_user_id) {
      throw new BadRequestException('O proprietário da loja não pode ser removido.');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.store_members.delete({ where: { id: member.id } });
      await this.auditService.log({
        client: tx,
        actorUserId: user.id,
        storeId,
        action: 'store.member_removed',
        entityType: 'store_member',
        entityId: member.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        beforeData: {
          userId: member.user_id,
          roleSlug: member.store_roles.slug,
          status: member.status,
        },
      });
    });
    return { id: member.id, removed: true };
  }

  private async resolveStorePermissions(slugs: string[]) {
    const unique = [...new Set(slugs)];
    const invalid = unique.filter((slug) => !isStorePermission(slug));
    if (invalid.length > 0) {
      throw new BadRequestException(
        `Permissões inválidas para loja: ${invalid.join(', ')}.`,
      );
    }
    if (unique.length === 0) return [];
    const permissions = await this.prisma.permissions.findMany({
      where: { slug: { in: unique } },
      select: { id: true, slug: true },
    });
    if (permissions.length !== unique.length) {
      throw new ServiceUnavailableException('Permissões não configuradas. Execute o seed do banco de dados.');
    }
    return permissions;
  }

  private assertAssignableEmployeePermissions(slugs: string[]) {
    const unique = [...new Set(slugs)];
    const invalid = unique.filter((slug) => !isStorePermission(slug));
    if (invalid.length > 0) {
      throw new BadRequestException(
        `Permissões inválidas para loja: ${invalid.join(', ')}.`,
      );
    }
    const adminOnly = unique.filter((slug) => isAdminOnlyStorePermission(slug));
    if (adminOnly.length > 0) {
      throw new BadRequestException(
        `Permissões administrativas ou financeiras exclusivas não podem ser atribuídas a funcionários: ${adminOnly.join(', ')}.`,
      );
    }
  }

  private async resolveEmployeePermissions(slugs: string[]) {
    const unique = [...new Set(slugs)];
    this.assertAssignableEmployeePermissions(unique);
    if (unique.length === 0) return [];
    const permissions = await this.prisma.permissions.findMany({
      where: { slug: { in: unique } },
      select: { id: true, slug: true },
    });
    if (permissions.length !== unique.length) {
      throw new ServiceUnavailableException('Permissões não configuradas. Execute o seed do banco de dados.');
    }
    return permissions;
  }

  private async ensureEmployeeRoleInStore(
    tx: Prisma.TransactionClient,
    storeId: string,
    targetUserId: string,
    requestedRoleId?: string,
    requestedPermissions?: string[],
  ) {
    if (requestedRoleId && requestedPermissions !== undefined) {
      throw new BadRequestException(
        'Informe uma função da loja ou uma lista de permissões, não ambas.',
      );
    }
    if (requestedRoleId) {
      const role = await tx.store_roles.findUnique({
        where: { id: requestedRoleId },
        include: { store_role_permissions: { include: { permissions: true } } },
      });
      if (!role) throw new NotFoundException('Função não encontrada.');
      if (role.store_id !== storeId) {
        throw new BadRequestException('A função informada não pertence à loja.');
      }
      const rolePermissions = role.store_role_permissions.map(
        (item) => item.permissions.slug,
      );
      this.assertAssignableEmployeePermissions(rolePermissions);
      return {
        id: role.id,
        slug: role.slug,
        name: role.name,
        permissions: rolePermissions.sort(),
      };
    }

    const perms = await this.resolveEmployeePermissions(
      requestedPermissions ?? DEFAULT_STORE_EMPLOYEE_PERMISSIONS,
    );
    const slug = `func-${targetUserId.slice(0, 8)}`;
    const existingRole = await tx.store_roles.findUnique({
      where: { store_id_slug: { store_id: storeId, slug } },
    });
    const role = existingRole
      ? await tx.store_roles.update({
          where: { id: existingRole.id },
          data: { name: `Funcionário (${targetUserId.slice(0, 8)})` },
        })
      : await tx.store_roles.create({
          data: {
            store_id: storeId,
            slug,
            name: `Funcionário (${targetUserId.slice(0, 8)})`,
            is_system: false,
          },
        });

    await tx.store_role_permissions.deleteMany({ where: { store_role_id: role.id } });
    if (perms.length > 0) {
      await tx.store_role_permissions.createMany({
        data: perms.map((p) => ({ store_role_id: role.id, permission_id: p.id })),
      });
    }
    return {
      id: role.id,
      slug: role.slug,
      name: role.name,
      permissions: perms.map((p) => p.slug).sort(),
    };
  }

  async inviteMember(
    user: AuthenticatedUser,
    storeId: string,
    dto: InviteStoreMemberDto,
    context: AccessAuditContext,
  ) {
    const email = normalizeEmail(dto.email);
    const target = await this.prisma.users.findUnique({
      where: { email },
      select: { id: true, full_name: true, email: true, deleted_at: true },
    });
    if (!target || target.deleted_at !== null) {
      throw new NotFoundException('Usuário não encontrado para o e-mail informado.');
    }

    const store = await this.prisma.stores.findUniqueOrThrow({
      where: { id: storeId },
      select: {
        id: true,
        name: true,
        owner_user_id: true,
        status: true,
        is_enabled: true,
        deleted_at: true,
      },
    });
    if (store.status !== 'approved' || !store.is_enabled || store.deleted_at !== null) {
      throw new BadRequestException(
        'Somente lojas aprovadas e habilitadas podem convidar funcionários.',
      );
    }
    if (target.id === store.owner_user_id) {
      throw new BadRequestException('O proprietário já administra esta loja.');
    }
    if (target.id === user.id) {
      throw new ForbiddenException('Você não pode convidar a si mesmo.');
    }

    const existing = await this.prisma.store_members.findUnique({
      where: { store_id_user_id: { store_id: storeId, user_id: target.id } },
    });
    if (existing && existing.status === 'active') {
      throw new ConflictException('Este usuário já é funcionário ativo da loja.');
    }

    const employeeGlobalRole = await this.prisma.roles.findUnique({
      where: { slug: 'store_employee' },
    });

    const saved = await this.prisma.$transaction(async (tx) => {
      if (employeeGlobalRole) {
        await tx.user_roles.upsert({
          where: {
            user_id_role_id: { user_id: target.id, role_id: employeeGlobalRole.id },
          },
          update: {},
          create: {
            user_id: target.id,
            role_id: employeeGlobalRole.id,
            granted_by_user_id: user.id,
          },
        });
      }

      const roleInfo = await this.ensureEmployeeRoleInStore(
        tx,
        storeId,
        target.id,
        dto.storeRoleId,
        dto.permissions,
      );

      const member = existing
        ? await tx.store_members.update({
            where: { id: existing.id },
            data: {
              store_role_id: roleInfo.id,
              status: 'invited',
              invited_by_user_id: user.id,
            },
          })
        : await tx.store_members.create({
            data: {
              store_id: storeId,
              user_id: target.id,
              store_role_id: roleInfo.id,
              status: 'invited',
              invited_by_user_id: user.id,
            },
          });

      await this.auditService.log({
        client: tx,
        actorUserId: user.id,
        storeId,
        action: 'store.member_invited',
        entityType: 'store_member',
        entityId: member.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        afterData: {
          userId: target.id,
          email: target.email,
          roleId: roleInfo.id,
          permissions: roleInfo.permissions,
          status: 'invited',
        },
      });

      await this.notificationsService.emitInApp({
        client: tx,
        userId: target.id,
        storeId,
        type: 'store.member_invited',
        title: 'Convite para trabalhar em loja',
        body: `Você foi convidado para atuar na loja "${store.name}".`,
        data: { memberId: member.id, storeId, storeName: store.name },
      });

      return { member, roleInfo };
    });

    return {
      id: saved.member.id,
      storeId,
      userId: target.id,
      userName: target.full_name,
      userEmail: target.email,
      status: saved.member.status,
      role: saved.roleInfo,
    };
  }

  async registerEmployee(
    user: AuthenticatedUser,
    storeId: string,
    dto: RegisterStoreEmployeeDto,
    context: AccessAuditContext,
  ) {
    const email = normalizeEmail(dto.email);
    const existingUser = await this.prisma.users.findUnique({ where: { email } });
    if (existingUser) {
      throw new ConflictException('E-mail já cadastrado. Utilize o fluxo de convite.');
    }

    const passwordHash = await hashPassword(dto.password);
    const employeeGlobalRole = await this.prisma.roles.findUnique({
      where: { slug: 'store_employee' },
    });
    if (!employeeGlobalRole) {
      throw new ServiceUnavailableException('Papel store_employee não configurado.');
    }

    const store = await this.prisma.stores.findUniqueOrThrow({
      where: { id: storeId },
      select: {
        id: true,
        name: true,
        status: true,
        is_enabled: true,
        deleted_at: true,
      },
    });
    if (store.status !== 'approved' || !store.is_enabled || store.deleted_at !== null) {
      throw new BadRequestException(
        'Somente lojas aprovadas e habilitadas podem cadastrar funcionários.',
      );
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const employeeUser = await tx.users.create({
        data: {
          email,
          password_hash: passwordHash,
          full_name: dto.fullName.trim(),
          phone: dto.phone ? normalizePhone(dto.phone) : null,
          status: 'active',
          password_changed_at: new Date(),
        },
      });

      await tx.user_roles.create({
        data: {
          user_id: employeeUser.id,
          role_id: employeeGlobalRole.id,
          granted_by_user_id: user.id,
        },
      });

      const roleInfo = await this.ensureEmployeeRoleInStore(
        tx,
        storeId,
        employeeUser.id,
        dto.storeRoleId,
        dto.permissions,
      );

      const member = await tx.store_members.create({
        data: {
          store_id: storeId,
          user_id: employeeUser.id,
          store_role_id: roleInfo.id,
          status: 'active',
          invited_by_user_id: user.id,
          joined_at: new Date(),
        },
      });

      await this.auditService.log({
        client: tx,
        actorUserId: user.id,
        storeId,
        action: 'store.employee_registered',
        entityType: 'store_member',
        entityId: member.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        afterData: {
          userId: employeeUser.id,
          email: employeeUser.email,
          roleId: roleInfo.id,
          permissions: roleInfo.permissions,
          status: member.status,
        },
      });

      await this.notificationsService.emitInApp({
        client: tx,
        userId: employeeUser.id,
        storeId,
        type: 'store.employee_registered',
        title: 'Conta de funcionário criada',
        body: `Sua conta individual foi vinculada à loja "${store.name}".`,
        data: { memberId: member.id, storeId, storeName: store.name },
      });

      return { employeeUser, member, roleInfo };
    });

    return {
      id: created.member.id,
      storeId,
      userId: created.employeeUser.id,
      userName: created.employeeUser.full_name,
      userEmail: created.employeeUser.email,
      status: created.member.status,
      role: created.roleInfo,
    };
  }

  async updateMemberPermissions(
    user: AuthenticatedUser,
    storeId: string,
    memberId: string,
    dto: UpdateMemberPermissionsDto,
    context: AccessAuditContext,
  ) {
    const member = await this.prisma.store_members.findUnique({
      where: { id: memberId },
      include: {
        store_roles: {
          include: { store_role_permissions: { include: { permissions: true } } },
        },
      },
    });
    if (!member) throw new NotFoundException('Membro não encontrado.');
    await this.storeAccess.assertResourceInStore(
      user,
      storeId,
      member.store_id,
      'store_members.manage',
      context,
    );
    if (member.user_id === user.id) {
      throw new ForbiddenException('Você não pode alterar as próprias permissões.');
    }
    const store = await this.prisma.stores.findUniqueOrThrow({
      where: { id: storeId },
      select: { owner_user_id: true },
    });
    if (member.user_id === store.owner_user_id) {
      throw new BadRequestException('O proprietário da loja não pode ser alterado por este fluxo.');
    }

    const beforePermissions = member.store_roles.store_role_permissions
      .map((item) => item.permissions.slug)
      .sort();

    const roleInfo = await this.prisma.$transaction(async (tx) => {
      const nextRole = await this.ensureEmployeeRoleInStore(
        tx,
        storeId,
        member.user_id,
        undefined,
        dto.permissions,
      );

      if (member.store_role_id !== nextRole.id) {
        await tx.store_members.update({
          where: { id: member.id },
          data: { store_role_id: nextRole.id },
        });
      }

      await this.auditService.log({
        client: tx,
        actorUserId: user.id,
        storeId,
        action: 'store.member_permissions_updated',
        entityType: 'store_member',
        entityId: member.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        beforeData: { permissions: beforePermissions },
        afterData: { permissions: nextRole.permissions },
      });

      return nextRole;
    });

    return {
      id: member.id,
      storeId,
      userId: member.user_id,
      status: member.status,
      role: roleInfo,
    };
  }

  async getActivityHistory(storeId: string, query: StoreActivityQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 30;
    const where: Prisma.audit_logsWhereInput = {
      store_id: storeId,
      ...(query.actorUserId ? { actor_user_id: query.actorUserId } : {}),
      ...(query.action
        ? { action: { contains: query.action.trim(), mode: 'insensitive' } }
        : {}),
    };

    const [total, items] = await Promise.all([
      this.prisma.audit_logs.count({ where }),
      this.prisma.audit_logs.findMany({
        where,
        orderBy: { created_at: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          users: { select: { id: true, full_name: true, email: true } },
        },
      }),
    ]);

    return {
      items: items.map((log) => ({
        id: log.id,
        action: log.action,
        entityType: log.entity_type,
        entityId: log.entity_id,
        result: log.result,
        reason: log.reason,
        beforeData: log.before_data,
        afterData: log.after_data,
        actor: log.users
          ? { id: log.users.id, fullName: log.users.full_name, email: log.users.email }
          : null,
        createdAt: log.created_at,
      })),
      total,
      page,
      limit,
    };
  }

  // -------------------- Entregadores e entregas --------------------

  async listCouriers(storeId: string) {
    const links = await this.prisma.store_couriers.findMany({
      where: { store_id: storeId },
      orderBy: { linked_at: 'desc' },
      include: {
        courier_profiles: {
          select: {
            id: true,
            status: true,
            work_mode: true,
            is_available: true,
            is_online: true,
            users_courier_profiles_user_idTousers: {
              select: { id: true, full_name: true, phone: true },
            },
            courier_vehicles: {
              where: { is_active: true },
              take: 1,
              select: { type: true, brand: true, model: true },
            },
          },
        },
      },
    });
    return {
      items: links.map((link) => ({
        id: link.id,
        storeId: link.store_id,
        courierId: link.courier_id,
        userId: link.courier_profiles.users_courier_profiles_user_idTousers.id,
        courierName: link.courier_profiles.users_courier_profiles_user_idTousers.full_name,
        phone: link.courier_profiles.users_courier_profiles_user_idTousers.phone,
        courierStatus: link.courier_profiles.status,
        workMode: link.courier_profiles.work_mode,
        isOnline: link.courier_profiles.is_online,
        isAvailable: link.courier_profiles.is_available,
        vehicle: link.courier_profiles.courier_vehicles[0] ?? null,
        status: link.status,
        linkedAt: link.linked_at,
      })),
    };
  }

  async inviteCourier(
    user: AuthenticatedUser,
    storeId: string,
    dto: InviteStoreCourierDto,
    context: AccessAuditContext,
  ) {
    if (!dto.courierId && !dto.email) {
      throw new BadRequestException('Informe courierId ou email do entregador.');
    }
    if (dto.courierId && dto.email) {
      throw new BadRequestException('Informe apenas courierId ou email, não ambos.');
    }

    const store = await this.prisma.stores.findUnique({
      where: { id: storeId },
      select: { id: true, name: true, status: true, is_enabled: true, deleted_at: true },
    });
    if (!store || store.deleted_at !== null) {
      throw new NotFoundException('Loja não encontrada.');
    }
    if (store.status !== 'approved' || !store.is_enabled) {
      throw new BadRequestException(
        'Somente lojas aprovadas e habilitadas podem convidar entregadores.',
      );
    }

    const courier = dto.courierId
      ? await this.prisma.courier_profiles.findUnique({
          where: { id: dto.courierId },
          include: { users_courier_profiles_user_idTousers: { select: { id: true, full_name: true } } },
        })
      : await this.prisma.courier_profiles.findFirst({
          where: {
            users_courier_profiles_user_idTousers: {
              email: normalizeEmail(dto.email!),
              deleted_at: null,
            },
          },
          include: { users_courier_profiles_user_idTousers: { select: { id: true, full_name: true } } },
        });

    if (!courier || courier.deleted_at !== null) {
      throw new NotFoundException('Entregador não encontrado.');
    }

    // A loja não pode aprovar documentos legais nem ignorar a aprovação da plataforma.
    if (courier.status !== 'approved') {
      throw new BadRequestException(
        'Somente entregadores com cadastro aprovado pela plataforma podem ser vinculados a lojas.',
      );
    }

    const existing = await this.prisma.store_couriers.findUnique({
      where: { store_id_courier_id: { store_id: storeId, courier_id: courier.id } },
    });
    if (existing && existing.status === 'active') {
      throw new ConflictException('Este entregador já está vinculado e ativo nesta loja.');
    }

    const link = await this.prisma.$transaction(async (tx) => {
      const saved = existing
        ? await tx.store_couriers.update({
            where: { id: existing.id },
            data: { status: 'invited', linked_at: new Date() },
          })
        : await tx.store_couriers.create({
            data: {
              store_id: storeId,
              courier_id: courier.id,
              status: 'invited',
            },
          });

      await this.auditService.log({
        client: tx,
        actorUserId: user.id,
        storeId,
        action: 'store.courier_invited',
        entityType: 'store_courier',
        entityId: saved.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        afterData: { courierId: courier.id, status: saved.status },
      });

      await this.notificationsService.emitInApp({
        client: tx,
        userId: courier.users_courier_profiles_user_idTousers.id,
        storeId,
        type: 'courier.store_invitation_received',
        title: 'Convite de vínculo com loja',
        body: `A loja "${store.name}" convidou você para atuar como entregador vinculado.`,
        data: { linkId: saved.id, storeId, storeName: store.name },
      });

      return saved;
    });

    return {
      id: link.id,
      storeId: link.store_id,
      courierId: link.courier_id,
      courierName: courier.users_courier_profiles_user_idTousers.full_name,
      status: link.status,
      linkedAt: link.linked_at,
    };
  }

  async updateCourierLinkStatus(
    user: AuthenticatedUser,
    storeId: string,
    linkId: string,
    dto: UpdateStoreCourierStatusDto,
    context: AccessAuditContext,
  ) {
    const link = await this.prisma.store_couriers.findUnique({
      where: { id: linkId },
      include: {
        courier_profiles: {
          select: { status: true, deleted_at: true },
        },
      },
    });
    if (!link) throw new NotFoundException('Vínculo de entregador não encontrado.');
    await this.storeAccess.assertResourceInStore(
      user,
      storeId,
      link.store_id,
      'store_couriers.manage',
      context,
    );

    if (link.status === 'removed' && dto.status !== 'removed') {
      throw new BadRequestException(
        'Um vínculo removido precisa de um novo convite aceito pelo entregador.',
      );
    }

    if (link.status === 'invited') {
      if (dto.status === 'active') {
        throw new BadRequestException(
          'O entregador precisa aceitar o convite antes de ativar o vínculo.',
        );
      }
      if (dto.status !== 'removed') {
        throw new BadRequestException(
          'Um convite pendente só pode ser cancelado (removido) pela loja.',
        );
      }
    }

    if (dto.status === 'active') {
      if (link.status === 'removed') {
        throw new BadRequestException(
          'Um vínculo removido precisa de um novo convite aceito pelo entregador.',
        );
      }
      if (
        link.courier_profiles.status !== 'approved' ||
        link.courier_profiles.deleted_at !== null
      ) {
        throw new BadRequestException(
          'Somente entregadores aprovados e ativos na plataforma podem ter o vínculo ativado.',
        );
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.store_couriers.update({
        where: { id: link.id },
        data: { status: dto.status },
      });

      await this.auditService.log({
        client: tx,
        actorUserId: user.id,
        storeId,
        action: 'store.courier_link_status_updated',
        entityType: 'store_courier',
        entityId: link.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        beforeData: { status: link.status },
        afterData: {
          status: saved.status,
          courierPlatformStatus: link.courier_profiles.status,
        },
      });

      return saved;
    });

    return {
      id: updated.id,
      storeId: updated.store_id,
      courierId: updated.courier_id,
      status: updated.status,
      linkedAt: updated.linked_at,
    };
  }

  async removeCourierLink(
    user: AuthenticatedUser,
    storeId: string,
    linkId: string,
    context: AccessAuditContext,
  ) {
    return this.updateCourierLinkStatus(
      user,
      storeId,
      linkId,
      { status: 'removed' },
      context,
    );
  }

  async listDeliveriesHistory(storeId: string) {
    const deliveries = await this.prisma.deliveries.findMany({
      where: {
        store_id: storeId,
        status: { in: ['delivered', 'cancelled', 'failed'] },
      },
      orderBy: [{ delivered_at: 'desc' }, { created_at: 'desc' }],
      take: 100,
      select: {
        id: true,
        order_id: true,
        store_id: true,
        courier_id: true,
        status: true,
        delivery_fee_cents: true,
        courier_amount_cents: true,
        delivered_at: true,
        cancelled_at: true,
        created_at: true,
      },
    });
    return {
      items: deliveries.map((delivery) => ({
        id: delivery.id,
        orderId: delivery.order_id,
        storeId: delivery.store_id,
        courierId: delivery.courier_id,
        status: delivery.status,
        deliveryFeeCents: cents(delivery.delivery_fee_cents),
        courierAmountCents: cents(delivery.courier_amount_cents),
        deliveredAt: delivery.delivered_at,
        cancelledAt: delivery.cancelled_at,
        createdAt: delivery.created_at,
      })),
    };
  }

  async listDeliveries(storeId: string) {
    const deliveries = await this.prisma.deliveries.findMany({
      where: { store_id: storeId },
      orderBy: { created_at: 'desc' },
      take: 100,
      select: {
        id: true,
        order_id: true,
        store_id: true,
        courier_id: true,
        status: true,
        delivery_fee_cents: true,
        courier_amount_cents: true,
        created_at: true,
        updated_at: true,
      },
    });
    return {
      items: deliveries.map((delivery) => ({
        id: delivery.id,
        orderId: delivery.order_id,
        storeId: delivery.store_id,
        courierId: delivery.courier_id,
        status: delivery.status,
        deliveryFeeCents: cents(delivery.delivery_fee_cents),
        courierAmountCents: cents(delivery.courier_amount_cents),
        createdAt: delivery.created_at,
        updatedAt: delivery.updated_at,
      })),
    };
  }

  // -------------------- Relatórios --------------------

  async getReportSummary(
    user: AuthenticatedUser,
    storeId: string,
    context: AccessAuditContext,
  ) {
    const [ordersCount, ordersAgg, byStatus, productsCount, membersCount] = await Promise.all([
      this.prisma.orders.count({ where: { store_id: storeId } }),
      this.prisma.orders.aggregate({
        where: { store_id: storeId, status: { not: 'cancelled' } },
        _sum: { total_cents: true },
      }),
      this.prisma.orders.groupBy({
        by: ['status'],
        where: { store_id: storeId },
        _count: { _all: true },
        _sum: { total_cents: true },
      }),
      this.prisma.products.count({ where: { store_id: storeId, deleted_at: null } }),
      this.prisma.store_members.count({ where: { store_id: storeId, status: 'active' } }),
    ]);

    await this.auditService.logSafely({
      actorUserId: user.id,
      storeId,
      action: 'store.report_viewed',
      entityType: 'store',
      entityId: storeId,
      ipAddress: context.ip ?? null,
      userAgent: context.userAgent ?? null,
      metadata: { report: 'summary' },
    });

    return {
      storeId,
      ordersCount,
      nonCancelledOrdersTotalCents: cents(ordersAgg._sum.total_cents),
      ordersByStatus: byStatus.map((entry) => ({
        status: entry.status,
        count: entry._count._all,
        totalCents: cents(entry._sum.total_cents),
      })),
      productsCount,
      activeMembersCount: membersCount,
    };
  }

  // -------------------- Financeiro --------------------

  async getFinanceSummary(
    user: AuthenticatedUser,
    storeId: string,
    context: AccessAuditContext,
  ) {
    const [paidPayments, ordersAgg, refundsAgg] = await Promise.all([
      this.prisma.payments.aggregate({
        where: { store_id: storeId, status: 'paid' },
        _count: { _all: true },
        _sum: {
          amount_cents: true,
          store_amount_cents: true,
          delivery_fee_cents: true,
          courier_amount_cents: true,
        },
      }),
      this.prisma.orders.aggregate({
        where: { store_id: storeId, status: { not: 'cancelled' } },
        _count: { _all: true },
        _sum: { total_cents: true },
      }),
      this.prisma.refunds.aggregate({
        where: { store_id: storeId, status: 'processed' },
        _count: { _all: true },
        _sum: { amount_cents: true },
      }),
    ]);

    await this.auditService.logSafely({
      actorUserId: user.id,
      storeId,
      action: 'store.finance_viewed',
      entityType: 'store',
      entityId: storeId,
      ipAddress: context.ip ?? null,
      userAgent: context.userAgent ?? null,
      metadata: { scope: 'summary' },
    });

    return {
      storeId,
      paidPaymentsCount: paidPayments._count._all,
      paidAmountCents: cents(paidPayments._sum.amount_cents),
      storeAmountCents: cents(paidPayments._sum.store_amount_cents),
      deliveryFeeCents: cents(paidPayments._sum.delivery_fee_cents),
      courierAmountCents: cents(paidPayments._sum.courier_amount_cents),
      nonCancelledOrdersCount: ordersAgg._count._all,
      nonCancelledOrdersTotalCents: cents(ordersAgg._sum.total_cents),
      processedRefundsCount: refundsAgg._count._all,
      processedRefundsAmountCents: cents(refundsAgg._sum.amount_cents),
    };
  }

  async listBankAccounts(
    user: AuthenticatedUser,
    storeId: string,
    context: AccessAuditContext,
  ) {
    const accounts = await this.prisma.store_financial_accounts.findMany({
      where: { store_id: storeId },
      orderBy: { created_at: 'asc' },
      select: {
        id: true,
        provider: true,
        holder_name: true,
        holder_document_masked: true,
        account_type: true,
        status: true,
        is_default: true,
        created_at: true,
        updated_at: true,
      },
    });

    await this.auditService.logSafely({
      actorUserId: user.id,
      storeId,
      action: 'store.bank_data_viewed',
      entityType: 'store',
      entityId: storeId,
      ipAddress: context.ip ?? null,
      userAgent: context.userAgent ?? null,
      metadata: { accountsCount: accounts.length },
    });

    return {
      items: accounts.map((account) => ({
        id: account.id,
        storeId,
        provider: account.provider,
        holderName: account.holder_name,
        holderDocumentMasked: account.holder_document_masked,
        accountType: account.account_type,
        status: account.status,
        isDefault: account.is_default,
        createdAt: account.created_at,
        updatedAt: account.updated_at,
      })),
    };
  }

  async getSubscription(
    user: AuthenticatedUser,
    storeId: string,
    context: AccessAuditContext,
  ) {
    const subscriptions = await this.prisma.subscriptions.findMany({
      where: { store_id: storeId },
      orderBy: { created_at: 'desc' },
      include: {
        subscription_plans: {
          select: { id: true, slug: true, name: true, interval: true, price_cents: true },
        },
      },
    });

    await this.auditService.logSafely({
      actorUserId: user.id,
      storeId,
      action: 'store.subscription_viewed',
      entityType: 'store',
      entityId: storeId,
      ipAddress: context.ip ?? null,
      userAgent: context.userAgent ?? null,
    });

    return {
      items: subscriptions.map((subscription) => ({
        id: subscription.id,
        storeId: subscription.store_id,
        status: subscription.status,
        startedAt: subscription.started_at,
        trialEndsAt: subscription.trial_ends_at,
        currentPeriodStart: subscription.current_period_start,
        currentPeriodEnd: subscription.current_period_end,
        cancelAtPeriodEnd: subscription.cancel_at_period_end,
        plan: {
          id: subscription.subscription_plans.id,
          slug: subscription.subscription_plans.slug,
          name: subscription.subscription_plans.name,
          interval: subscription.subscription_plans.interval,
          priceCents: cents(subscription.subscription_plans.price_cents),
        },
      })),
    };
  }

  async getSettings(storeId: string) {
    const [store, settings] = await Promise.all([
      this.prisma.stores.findUnique({
        where: { id: storeId },
        select: {
          id: true,
          name: true,
          slug: true,
          status: true,
          is_enabled: true,
          timezone: true,
        },
      }),
      this.prisma.store_settings.findUnique({ where: { store_id: storeId } }),
    ]);
    if (!store) throw new NotFoundException('Loja não encontrada.');

    return {
      store: {
        id: store.id,
        name: store.name,
        slug: store.slug,
        status: store.status,
        isEnabled: store.is_enabled,
        timezone: store.timezone,
      },
      settings: settings
        ? {
            acceptsDelivery: settings.accepts_delivery,
            acceptsPickup: settings.accepts_pickup,
            defaultDeliveryFeeCents: cents(settings.default_delivery_fee_cents),
            minimumOrderCents: cents(settings.minimum_order_cents),
            estimatedPrepMinutes: settings.estimated_prep_minutes,
            maxActiveOrders: settings.max_active_orders,
            autoAcceptOrders: settings.auto_accept_orders,
            acceptedPaymentMethods: settings.accepted_payment_methods,
          }
        : null,
    };
  }
}
