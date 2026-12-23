import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { sanitizeIp } from '../../common/utils/request.util';
import { sanitizeAuditValue } from '../../common/utils/audit-sanitizer';

export type AuditLogResult = 'success' | 'denied' | 'failure';

export interface AuditLogInput {
  actorUserId?: string | null;
  storeId?: string | null;
  action: string;
  entityType?: string | null;
  entityId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  beforeData?: Record<string, unknown>;
  afterData?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  result?: AuditLogResult;
  reason?: string | null;
  client?: Prisma.TransactionClient;
}

export interface ListAuditLogsInput {
  page: number;
  limit: number;
  action?: string;
  storeId?: string;
  actorUserId?: string;
  result?: AuditLogResult;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async log(input: AuditLogInput): Promise<void> {
    const client = input.client ?? this.prisma;
    const trimmedReason = input.reason?.trim();
    const data: Prisma.audit_logsUncheckedCreateInput = {
      actor_user_id: input.actorUserId ?? null,
      store_id: input.storeId ?? null,
      action: input.action,
      entity_type: input.entityType ?? null,
      entity_id: input.entityId ?? null,
      ip_address: sanitizeIp(input.ipAddress),
      user_agent: input.userAgent ? input.userAgent.slice(0, 500) : null,
      result: input.result ?? 'success',
      reason: trimmedReason ? trimmedReason.slice(0, 500) : null,
      metadata: sanitizeAuditValue(input.metadata ?? {}) as Prisma.InputJsonValue,
    };
    if (input.beforeData !== undefined) {
      data.before_data = sanitizeAuditValue(input.beforeData) as Prisma.InputJsonValue;
    }
    if (input.afterData !== undefined) {
      data.after_data = sanitizeAuditValue(input.afterData) as Prisma.InputJsonValue;
    }
    await client.audit_logs.create({ data });
  }

  async logSafely(input: AuditLogInput): Promise<void> {
    try {
      await this.log(input);
    } catch (error) {
      this.logger.warn(
        `Não foi possível registrar auditoria '${input.action}': ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  async listLogs(query: ListAuditLogsInput) {
    const page = query.page;
    const limit = query.limit;
    const where: Prisma.audit_logsWhereInput = {
      ...(query.action ? { action: { contains: query.action.trim(), mode: 'insensitive' } } : {}),
      ...(query.storeId ? { store_id: query.storeId } : {}),
      ...(query.actorUserId ? { actor_user_id: query.actorUserId } : {}),
      ...(query.result ? { result: query.result } : {}),
    };

    const [total, logs] = await Promise.all([
      this.prisma.audit_logs.count({ where }),
      this.prisma.audit_logs.findMany({
        where,
        orderBy: { created_at: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return {
      items: logs.map((log) => ({
        id: log.id,
        actorUserId: log.actor_user_id,
        storeId: log.store_id,
        action: log.action,
        entityType: log.entity_type,
        entityId: log.entity_id,
        result: log.result,
        reason: log.reason,
        beforeData: log.before_data,
        afterData: log.after_data,
        metadata: log.metadata,
        createdAt: log.created_at,
      })),
      total,
      page,
      limit,
    };
  }
}
