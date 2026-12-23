import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import {
  isAdminOnlyStorePermission,
  isStorePermission,
  STORE_PERMISSION_SLUGS,
} from '../../common/permissions.constants';

export interface AccessAuditContext {
  ip?: string | null;
  userAgent?: string | null;
  method?: string;
  path?: string;
}

export interface StoreAccessContext {
  storeId: string;
  effectivePermissions: string[];
  isOwner: boolean;
  isSuperAdmin: boolean;
  memberId: string | null;
  storeRoleId: string | null;
}

/**
 * Fonte única de verdade para autorização de loja no servidor.
 * Nunca confia em store_id/ids enviados pelo frontend sem conferir o vínculo
 * do usuário autenticado e a permissão efetiva naquela loja.
 *
 * - SUPER_ADMIN: usa apenas as permissões globais atribuídas ao perfil.
 * - STORE_ADMIN: proprietário tem administração plena da própria loja; membro
 *   administrador não proprietário usa as permissões da função da loja.
 * - STORE_EMPLOYEE: usa somente as permissões configuradas pelo lojista na
 *   função da loja, sem nunca receber automaticamente permissões financeiras,
 *   dados bancários, assinaturas ou administração geral.
 */
@Injectable()
export class StoreAccessService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async assertStorePermission(
    user: AuthenticatedUser,
    storeId: string,
    permission: string,
    auditContext: AccessAuditContext = {},
  ): Promise<StoreAccessContext> {
    if (!isStorePermission(permission)) {
      throw new ForbiddenException('Permissão de loja inválida.');
    }

    const store = await this.prisma.stores.findUnique({
      where: { id: storeId },
      select: { id: true, owner_user_id: true, deleted_at: true },
    });
    if (!store || store.deleted_at !== null) {
      throw new NotFoundException('Loja não encontrada.');
    }

    const hasAdminProfile = user.profiles.includes('STORE_ADMIN');
    const hasEmployeeProfile = user.profiles.includes('STORE_EMPLOYEE');
    const hasStaffProfile = hasAdminProfile || hasEmployeeProfile;
    const isSuperAdmin = user.profiles.includes('SUPER_ADMIN');

    if (isSuperAdmin) {
      if (user.permissions.includes(permission)) {
        return {
          storeId,
          effectivePermissions: STORE_PERMISSION_SLUGS.filter((slug) =>
            user.permissions.includes(slug),
          ),
          isOwner: false,
          isSuperAdmin: true,
          memberId: null,
          storeRoleId: null,
        };
      }
      await this.deny(
        user,
        storeId,
        permission,
        'missing_platform_permission',
        auditContext,
      );
    }

    if (!hasStaffProfile) {
      await this.deny(user, storeId, permission, 'profile_not_allowed', auditContext);
    }

    const membership = await this.prisma.store_members.findFirst({
      where: { store_id: storeId, user_id: user.id },
      include: {
        store_roles: {
          include: {
            store_role_permissions: {
              include: { permissions: true },
            },
          },
        },
      },
    });

    const isOwner = store.owner_user_id === user.id && hasAdminProfile;

    if (membership && membership.status === 'active') {
      if (isAdminOnlyStorePermission(permission) && !hasAdminProfile) {
        await this.deny(
          user,
          storeId,
          permission,
          'admin_only_permission',
          auditContext,
          membership.id,
        );
      }

      const rolePermissions = membership.store_roles.store_role_permissions.map(
        (item) => item.permissions.slug,
      );
      const effectivePermissions = rolePermissions.filter(
        (slug) =>
          isStorePermission(slug) && (hasAdminProfile || !isAdminOnlyStorePermission(slug)),
      );

      if (effectivePermissions.includes(permission)) {
        return {
          storeId,
          effectivePermissions,
          isOwner,
          isSuperAdmin: false,
          memberId: membership.id,
          storeRoleId: membership.store_role_id,
        };
      }

      if (!isOwner) {
        await this.deny(
          user,
          storeId,
          permission,
          'missing_store_permission',
          auditContext,
          membership.id,
        );
      }
    }

    if (isOwner) {
      if (isAdminOnlyStorePermission(permission) && !hasAdminProfile) {
        await this.deny(
          user,
          storeId,
          permission,
          'admin_only_permission',
          auditContext,
          membership?.id ?? null,
        );
      }
      return {
        storeId,
        effectivePermissions: [...STORE_PERMISSION_SLUGS],
        isOwner: true,
        isSuperAdmin: false,
        memberId: membership?.id ?? null,
        storeRoleId: membership?.store_role_id ?? null,
      };
    }

    let reason = 'profile_not_allowed';
    if (membership && membership.status !== 'active') {
      reason = 'membership_inactive';
    } else if (!membership) {
      reason = 'not_linked_to_store';
    } else if (hasStaffProfile) {
      reason = 'missing_store_permission';
    }

    await this.deny(user, storeId, permission, reason, auditContext, membership?.id ?? null);
    throw new ForbiddenException('Você não tem permissão para acessar os dados desta loja.');
  }

  /**
   * Garante que um recurso carregado pelo id pertence à loja da rota.
   * Um id de outra loja é tratado como inexistente e registrado como tentativa
   * de acesso cruzado, sem revelar que o recurso existe em outro lugar.
   */
  async assertResourceInStore(
    user: AuthenticatedUser,
    pathStoreId: string,
    resourceStoreId: string,
    permission: string,
    auditContext: AccessAuditContext = {},
  ): Promise<void> {
    if (resourceStoreId !== pathStoreId) {
      await this.auditService.logSafely({
        actorUserId: user.id,
        storeId: pathStoreId,
        action: 'security.cross_store_access_denied',
        entityType: 'store',
        entityId: pathStoreId,
        ipAddress: auditContext.ip ?? null,
        userAgent: auditContext.userAgent ?? null,
        result: 'denied',
        reason: 'resource_store_mismatch',
        metadata: {
          requiredPermission: permission,
          resourceStoreId,
          method: auditContext.method ?? null,
          path: auditContext.path ?? null,
          profiles: user.profiles,
        },
      });
      throw new NotFoundException('Recurso não encontrado.');
    }
  }

  private async deny(
    user: AuthenticatedUser,
    storeId: string,
    permission: string,
    reason: string,
    auditContext: AccessAuditContext,
    memberId: string | null = null,
  ): Promise<never> {
    await this.auditService.logSafely({
      actorUserId: user.id,
      storeId,
      action: 'security.store_access_denied',
      entityType: 'store',
      entityId: storeId,
      ipAddress: auditContext.ip ?? null,
      userAgent: auditContext.userAgent ?? null,
      result: 'denied',
      reason,
      metadata: {
        requiredPermission: permission,
        memberId,
        profiles: user.profiles,
        method: auditContext.method ?? null,
        path: auditContext.path ?? null,
      },
    });
    throw new ForbiddenException('Você não tem permissão para acessar os dados desta loja.');
  }
}
