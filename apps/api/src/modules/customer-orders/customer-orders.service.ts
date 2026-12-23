import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { StoresService } from '../stores/stores.service';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { AccessAuditContext } from '../access-control/store-access.service';

function cents(value: bigint | number | null | undefined): number {
  return value === null || value === undefined ? 0 : Number(value);
}

@Injectable()
export class CustomerOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly storesService: StoresService,
  ) {}

  async checkStoreOrderEligibility(storeId: string) {
    const store = await this.storesService.assertStoreCanReceiveOrders(storeId);
    return {
      eligible: true,
      storeId: store.id,
      storeName: store.name,
      status: store.status,
    };
  }

  async listOwnOrders(userId: string) {
    const orders = await this.prisma.orders.findMany({
      where: { customer_id: userId },
      orderBy: { created_at: 'desc' },
      take: 100,
      select: {
        id: true,
        order_code: true,
        store_id: true,
        status: true,
        fulfillment_type: true,
        payment_method: true,
        subtotal_cents: true,
        discount_cents: true,
        delivery_fee_cents: true,
        total_cents: true,
        created_at: true,
        updated_at: true,
        stores: { select: { name: true, slug: true } },
      },
    });

    return {
      items: orders.map((order) => ({
        id: order.id,
        orderCode: order.order_code,
        storeId: order.store_id,
        storeName: order.stores.name,
        storeSlug: order.stores.slug,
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

  async getOwnOrder(
    user: AuthenticatedUser,
    orderId: string,
    context: AccessAuditContext,
  ) {
    const order = await this.prisma.orders.findUnique({
      where: { id: orderId },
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
        customer_notes: true,
        store_notes: true,
        created_at: true,
        updated_at: true,
        stores: { select: { name: true, slug: true } },
        order_items: {
          orderBy: { created_at: 'asc' },
          select: {
            id: true,
            product_id: true,
            product_name: true,
            quantity: true,
            unit_total_cents: true,
            line_total_cents: true,
          },
        },
        order_status_history: {
          orderBy: { created_at: 'asc' },
          select: {
            id: true,
            from_status: true,
            to_status: true,
            reason: true,
            created_at: true,
          },
        },
      },
    });
    if (!order) throw new NotFoundException('Pedido não encontrado.');

    if (order.customer_id !== user.id) {
      await this.auditService.logSafely({
        actorUserId: user.id,
        storeId: order.store_id,
        action: 'security.order_access_denied',
        entityType: 'order',
        entityId: order.id,
        ipAddress: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        result: 'denied',
        reason: 'not_order_owner',
        metadata: {
          profiles: user.profiles,
          method: context.method ?? null,
          path: context.path ?? null,
        },
      });
      // Não revela que o pedido existe para outro cliente.
      throw new NotFoundException('Pedido não encontrado.');
    }

    return {
      id: order.id,
      orderCode: order.order_code,
      storeId: order.store_id,
      storeName: order.stores.name,
      storeSlug: order.stores.slug,
      status: order.status,
      fulfillmentType: order.fulfillment_type,
      paymentMethod: order.payment_method,
      subtotalCents: cents(order.subtotal_cents),
      discountCents: cents(order.discount_cents),
      deliveryFeeCents: cents(order.delivery_fee_cents),
      totalCents: cents(order.total_cents),
      customerNotes: order.customer_notes,
      storeNotes: order.store_notes,
      createdAt: order.created_at,
      updatedAt: order.updated_at,
      items: order.order_items.map((item) => ({
        id: item.id,
        productId: item.product_id,
        productName: item.product_name,
        quantity: item.quantity,
        unitTotalCents: cents(item.unit_total_cents),
        lineTotalCents: cents(item.line_total_cents),
      })),
      history: order.order_status_history.map((entry) => ({
        id: entry.id,
        fromStatus: entry.from_status,
        toStatus: entry.to_status,
        reason: entry.reason,
        createdAt: entry.created_at,
      })),
    };
  }
}
