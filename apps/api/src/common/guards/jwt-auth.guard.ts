import { ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { CanActivate } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { AuthenticatedUser, JwtAccessPayload } from '../interfaces/authenticated-user.interface';
import { mapRoleSlugsToProfiles } from '../../modules/users/user.presenter';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<{ headers: Record<string, string | undefined>; user?: AuthenticatedUser }>();
    const authorization = request.headers.authorization;
    if (!authorization?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Autenticação necessária.');
    }

    const token = authorization.slice('Bearer '.length).trim();
    if (!token) throw new UnauthorizedException('Autenticação necessária.');

    let payload: JwtAccessPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtAccessPayload>(token);
    } catch {
      throw new UnauthorizedException('Sessão inválida ou expirada.');
    }

    if (payload.typ !== 'access' || typeof payload.sub !== 'string' || typeof payload.sid !== 'string') {
      throw new UnauthorizedException('Sessão inválida ou expirada.');
    }

    const session = await this.prisma.user_sessions.findUnique({
      where: { id: payload.sid },
      include: {
        users: {
          include: {
            user_roles_user_roles_user_idTousers: {
              include: {
                roles: {
                  include: {
                    role_permissions: { include: { permissions: true } },
                  },
                },
              },
            },
          },
        },
      },
    });

    const now = new Date();
    if (
      !session ||
      session.user_id !== payload.sub ||
      session.revoked_at !== null ||
      session.expires_at <= now ||
      !session.users ||
      session.users.deleted_at !== null
    ) {
      throw new UnauthorizedException('Sessão inválida ou expirada.');
    }

    const user = session.users;
    if (user.status !== 'active') {
      throw new ForbiddenException('Conta indisponível. Entre em contato com o suporte.');
    }

    const roles = user.user_roles_user_roles_user_idTousers.map((userRole) => userRole.roles);
    const profiles = mapRoleSlugsToProfiles(roles.map((role) => role.slug));
    const permissions = [
      ...new Set(
        roles.flatMap((role) =>
          role.role_permissions.map((rolePermission) => rolePermission.permissions.slug),
        ),
      ),
    ];

    request.user = {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      status: user.status,
      sessionId: session.id,
      profiles,
      permissions,
    };

    return true;
  }
}
