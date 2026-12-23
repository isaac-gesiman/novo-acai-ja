import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { PERMISSIONS_KEY } from '../decorators/require-permissions.decorator';
import { AuthenticatedUser } from '../interfaces/authenticated-user.interface';
import { getClientIp, getUserAgent } from '../utils/request.util';
import { AuditService } from '../../modules/audit/audit.service';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auditService: AuditService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) return true;

    const request = context.switchToHttp().getRequest<
      Request & { user?: AuthenticatedUser }
    >();
    if (!request.user) throw new UnauthorizedException('Autenticação necessária.');

    const missing = required.filter(
      (permission) => !request.user?.permissions.includes(permission),
    );
    if (missing.length > 0) {
      await this.auditService.logSafely({
        actorUserId: request.user.id,
        action: 'security.permission_denied',
        entityType: 'route',
        entityId: null,
        ipAddress: getClientIp(request),
        userAgent: getUserAgent(request),
        result: 'denied',
        reason: 'missing_platform_permission',
        metadata: {
          requiredPermissions: required,
          missingPermissions: missing,
          profiles: request.user.profiles,
          method: request.method,
          path: request.originalUrl ?? request.url,
        },
      });
      throw new ForbiddenException('Você não tem permissão para executar esta ação.');
    }
    return true;
  }
}
