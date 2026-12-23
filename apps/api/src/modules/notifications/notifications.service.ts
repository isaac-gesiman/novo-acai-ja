import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export interface CreateInAppNotificationInput {
  userId?: string | null;
  storeId?: string | null;
  orderId?: string | null;
  type: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  client?: Prisma.TransactionClient;
}

/**
 * Serviço de eventos de notificação.
 * Persiste notificações in-app no banco para consumo futuro pelos canais
 * completos (e-mail, push, WebSocket) na Etapa 13.
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async emitInApp(input: CreateInAppNotificationInput): Promise<void> {
    const client = input.client ?? this.prisma;
    await client.notifications.create({
      data: {
        user_id: input.userId ?? null,
        store_id: input.storeId ?? null,
        order_id: input.orderId ?? null,
        channel: 'in_app',
        type: input.type,
        title: input.title,
        body: input.body,
        data: (input.data ?? {}) as Prisma.InputJsonValue,
        status: 'pending',
      },
    });
  }

  async emitSafely(input: CreateInAppNotificationInput): Promise<void> {
    try {
      await this.emitInApp(input);
    } catch (error) {
      this.logger.warn(
        `Falha ao registrar notificação '${input.type}': ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}
