import {
  BadRequestException,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { STORE_PERMISSION_KEY } from '../../common/decorators/require-store-permission.decorator';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { getClientIp, getUserAgent } from '../../common/utils/request.util';
import {
  StoreAccessContext,
  StoreAccessService,
} from '../../modules/access-control/store-access.service';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type StoreScopedRequest = Request & {
  user?: AuthenticatedUser;
  storeAccess?: StoreAccessContext;
};

@Injectable()
export class StoreAccessGuard {
  constructor(
    private readonly reflector: Reflector,
    private readonly storeAccessService: StoreAccessService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const permission = this.reflector.getAllAndOverride<string>(STORE_PERMISSION_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!permission) return true;

    const request = context.switchToHttp().getRequest<StoreScopedRequest>();
    if (!request.user) throw new UnauthorizedException('Autenticação necessária.');

    const rawStoreId = request.params?.storeId;
    const storeId = Array.isArray(rawStoreId) ? rawStoreId[0] : rawStoreId;
    if (!storeId || !UUID_PATTERN.test(storeId)) {
      throw new BadRequestException('Identificador da loja inválido.');
    }

    request.storeAccess = await this.storeAccessService.assertStorePermission(
      request.user,
      storeId,
      permission,
      {
        ip: getClientIp(request),
        userAgent: getUserAgent(request),
        method: request.method,
        path: request.originalUrl ?? request.url,
      },
    );
    return true;
  }
}
