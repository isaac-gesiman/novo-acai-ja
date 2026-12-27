import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../../prisma/prisma.service';
import { PROFILE_TO_ROLE_SLUG, Profile, UserStatusValue } from '../../common/auth.constants';
import { hashPassword, verifyPassword } from '../../common/utils/password.util';
import { normalizeEmail, normalizePhone } from '../../common/utils/request.util';
import { generateOpaqueToken, hashToken } from '../../common/utils/token.util';
import { PHONE_MESSAGE } from '../../common/validation.constants';
import { ChangePasswordDto } from './dto/change-password.dto';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
import { RequestAccountClosureDto } from './dto/request-account-closure.dto';
import { RequestEmailChangeDto } from './dto/request-email-change.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import {
  mapRoleSlugsToProfiles,
  PublicUser,
  toPublicUser,
  userWithAccessInclude,
  UserWithAccess,
} from './user.presenter';

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
    private readonly mailService: MailService,
  ) {}

  async getMe(userId: string): Promise<{ user: PublicUser }> {
    const user = await this.findUserWithAccess(userId);
    return { user: toPublicUser(user) };
  }

  async updateProfile(
    userId: string,
    dto: UpdateProfileDto,
    ip: string | null,
    userAgent: string | null,
  ): Promise<{ user: PublicUser }> {
    const user = await this.findUserWithAccess(userId);
    const data: Prisma.usersUncheckedUpdateInput = {};
    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};

    if (dto.fullName !== undefined) {
      const fullName = dto.fullName.trim();
      data.full_name = fullName;
      before.fullName = user.full_name;
      after.fullName = fullName;
    }

    if (dto.phone !== undefined) {
      const phone = normalizePhone(dto.phone);
      if (dto.phone !== null && dto.phone.trim() !== '' && !phone) {
        throw new BadRequestException(PHONE_MESSAGE);
      }
      data.phone = phone;
      before.phone = user.phone;
      after.phone = phone;
    }

    if (dto.avatarUrl !== undefined) {
      const avatarUrl = dto.avatarUrl === null ? null : dto.avatarUrl.trim();
      data.avatar_url = avatarUrl;
      before.avatarUrl = user.avatar_url;
      after.avatarUrl = avatarUrl;
    }

    if (Object.keys(data).length === 0) {
      throw new BadRequestException('Informe ao menos um campo para atualizar.');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.users.update({ where: { id: userId }, data });
      await this.auditService.log({
        client: tx,
        actorUserId: userId,
        action: 'user.profile_updated',
        entityType: 'user',
        entityId: userId,
        ipAddress: ip,
        userAgent,
        beforeData: before,
        afterData: after,
      });
    });

    const updated = await this.findUserWithAccess(userId);
    return { user: toPublicUser(updated) };
  }

  async changePassword(
    userId: string,
    dto: ChangePasswordDto,
    ip: string | null,
    userAgent: string | null,
  ): Promise<{ message: string }> {
    if (dto.newPassword !== dto.confirmNewPassword) {
      throw new BadRequestException('As senhas não conferem.');
    }

    const user = await this.findUserWithAccess(userId);
    const currentValid = await verifyPassword(user.password_hash, dto.currentPassword);
    if (!currentValid) {
      throw new BadRequestException('Senha atual incorreta.');
    }
    if (dto.newPassword === dto.currentPassword) {
      throw new BadRequestException('A nova senha deve ser diferente da senha atual.');
    }

    const passwordHash = await hashPassword(dto.newPassword);
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.users.update({
        where: { id: userId },
        data: { password_hash: passwordHash, password_changed_at: now },
      });
      await tx.user_sessions.updateMany({
        where: { user_id: userId, revoked_at: null },
        data: { revoked_at: now },
      });
      await tx.email_change_tokens.updateMany({
        where: { user_id: userId, used_at: null },
        data: { used_at: now },
      });
      await this.auditService.log({
        client: tx,
        actorUserId: userId,
        action: 'user.password_changed',
        entityType: 'user',
        entityId: userId,
        ipAddress: ip,
        userAgent,
      });
    });

    return { message: 'Senha alterada com sucesso. Faça login novamente.' };
  }

  async requestEmailChange(
    userId: string,
    dto: RequestEmailChangeDto,
    ip: string | null,
    userAgent: string | null,
  ): Promise<{ message: string }> {
    const user = await this.findUserWithAccess(userId);
    const passwordValid = await verifyPassword(user.password_hash, dto.currentPassword);
    if (!passwordValid) {
      throw new BadRequestException('Senha atual incorreta.');
    }

    const newEmail = normalizeEmail(dto.newEmail);
    if (newEmail === user.email) {
      throw new BadRequestException('O novo e-mail deve ser diferente do atual.');
    }

    const existing = await this.prisma.users.findUnique({ where: { email: newEmail } });
    if (existing) {
      throw new ConflictException('E-mail indisponível.');
    }

    const token = generateOpaqueToken();
    const ttlMinutes = this.configService.get<number>('EMAIL_CHANGE_TTL_MINUTES') ?? 30;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + ttlMinutes * 60_000);

    const record = await this.prisma.$transaction(async (tx) => {
      await tx.email_change_tokens.updateMany({
        where: { user_id: userId, used_at: null },
        data: { used_at: now },
      });
      const created = await tx.email_change_tokens.create({
        data: {
          user_id: userId,
          new_email: newEmail,
          token_hash: hashToken(token),
          expires_at: expiresAt,
        },
      });
      await this.auditService.log({
        client: tx,
        actorUserId: userId,
        action: 'auth.email_change_requested',
        entityType: 'user',
        entityId: userId,
        ipAddress: ip,
        userAgent,
        metadata: { newEmail, expiresAt: expiresAt.toISOString() },
      });
      return created;
    });

    try {
      await this.mailService.sendEmailChangeVerification(newEmail, user.full_name, token, ttlMinutes);
    } catch (error) {
      await this.prisma.email_change_tokens.update({
        where: { id: record.id },
        data: { used_at: new Date() },
      });
      this.logger.error(
        `Falha ao enviar confirmação de e-mail para usuário ${userId}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      throw new ServiceUnavailableException('Não foi possível enviar o e-mail de verificação. Tente novamente.');
    }

    return {
      message: 'Enviamos um link de confirmação para o novo e-mail. Confirme para concluir a alteração.',
    };
  }

  async confirmEmailChange(
    token: string,
    ip: string | null,
    userAgent: string | null,
  ): Promise<{ message: string }> {
    const record = await this.prisma.email_change_tokens.findUnique({
      where: { token_hash: hashToken(token) },
      include: { users: true },
    });
    const now = new Date();
    if (
      !record ||
      record.used_at !== null ||
      record.expires_at <= now ||
      !record.users ||
      record.users.deleted_at !== null
    ) {
      throw new BadRequestException('Token inválido ou expirado.');
    }

    const existing = await this.prisma.users.findUnique({ where: { email: record.new_email } });
    if (existing && existing.id !== record.user_id) {
      throw new BadRequestException('Não foi possível confirmar a alteração de e-mail.');
    }

    try {
      await this.prisma.$transaction(async (tx) => {
        const marked = await tx.email_change_tokens.updateMany({
          where: { id: record.id, used_at: null, expires_at: { gt: now } },
          data: { used_at: now },
        });
        if (marked.count !== 1) {
          throw new BadRequestException('Token inválido ou expirado.');
        }

        await tx.email_change_tokens.updateMany({
          where: { user_id: record.user_id, used_at: null },
          data: { used_at: now },
        });

        await tx.users.update({
          where: { id: record.user_id },
          data: {
            email: record.new_email,
            email_verified_at: now,
          },
        });

        await tx.user_sessions.updateMany({
          where: { user_id: record.user_id, revoked_at: null },
          data: { revoked_at: now },
        });

        await tx.password_reset_tokens.updateMany({
          where: { user_id: record.user_id, used_at: null },
          data: { used_at: now },
        });

        await this.auditService.log({
          client: tx,
          actorUserId: record.user_id,
          action: 'auth.email_changed',
          entityType: 'user',
          entityId: record.user_id,
          ipAddress: ip,
          userAgent,
          beforeData: { email: record.users.email },
          afterData: { email: record.new_email },
        });
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new BadRequestException('Não foi possível confirmar a alteração de e-mail.');
      }
      throw error;
    }

    return { message: 'E-mail alterado com sucesso. Faça login novamente com o novo endereço.' };
  }

  async requestAccountClosure(
    userId: string,
    dto: RequestAccountClosureDto,
    ip: string | null,
    userAgent: string | null,
  ): Promise<{ message: string; requestId: string; status: string }> {
    const user = await this.findUserWithAccess(userId);
    const passwordValid = await verifyPassword(user.password_hash, dto.currentPassword);
    if (!passwordValid) {
      throw new BadRequestException('Senha atual incorreta.');
    }

    const existing = await this.prisma.data_requests.findFirst({
      where: { user_id: userId, type: 'deletion', status: 'pending' },
      orderBy: { created_at: 'desc' },
    });
    if (existing) {
      return {
        message: 'Sua solicitação de encerramento de conta já está registrada e aguarda análise.',
        requestId: existing.id,
        status: existing.status,
      };
    }

    const request = await this.prisma.$transaction(async (tx) => {
      const created = await tx.data_requests.create({
        data: {
          user_id: userId,
          type: 'deletion',
          status: 'pending',
          description: dto.reason?.trim() || 'Solicitação de encerramento de conta pelo próprio usuário.',
        },
      });
      await this.auditService.log({
        client: tx,
        actorUserId: userId,
        action: 'user.account_closure_requested',
        entityType: 'data_request',
        entityId: created.id,
        ipAddress: ip,
        userAgent,
      });
      return created;
    });

    return {
      message: 'Solicitação de encerramento de conta registrada. Nossa equipe analisará o pedido conforme a LGPD.',
      requestId: request.id,
      status: request.status,
    };
  }

  async listUsers(query: ListUsersQueryDto): Promise<{ items: PublicUser[]; total: number; page: number; limit: number }> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const search = query.search?.trim();

    const where: Prisma.usersWhereInput = {
      deleted_at: null,
      ...(search
        ? {
            OR: [
              { email: { contains: search.toLowerCase(), mode: 'insensitive' } },
              { full_name: { contains: search, mode: 'insensitive' } },
              { phone: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [total, users] = await Promise.all([
      this.prisma.users.count({ where }),
      this.prisma.users.findMany({
        where,
        include: userWithAccessInclude,
        orderBy: { created_at: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return {
      items: users.map(toPublicUser),
      total,
      page,
      limit,
    };
  }

  async replaceUserRoles(
    adminUserId: string,
    targetUserId: string,
    profiles: Profile[],
    ip: string | null,
    userAgent: string | null,
  ): Promise<{ user: PublicUser }> {
    const target = await this.findUserWithAccessOrNull(targetUserId);
    if (!target) throw new NotFoundException('Usuário não encontrado.');

    const uniqueProfiles = [...new Set(profiles)];
    const roleSlugs = uniqueProfiles.map((profile) => PROFILE_TO_ROLE_SLUG[profile]);
    const roles = await this.prisma.roles.findMany({ where: { slug: { in: roleSlugs } } });
    if (roles.length !== roleSlugs.length) {
      throw new ServiceUnavailableException('Perfis de usuário não configurados. Execute o seed do banco de dados.');
    }

    const currentProfiles = mapRoleSlugsToProfiles(
      target.user_roles_user_roles_user_idTousers.map((userRole) => userRole.roles.slug),
    );

    if (
      currentProfiles.includes('SUPER_ADMIN') &&
      !uniqueProfiles.includes('SUPER_ADMIN') &&
      target.status === 'active'
    ) {
      const activeSuperAdmins = await this.countActiveSuperAdmins();
      if (activeSuperAdmins <= 1) {
        throw new BadRequestException('Não é possível remover o último SUPER_ADMIN ativo.');
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.user_roles.deleteMany({ where: { user_id: targetUserId } });
      await tx.user_roles.createMany({
        data: roles.map((role) => ({
          user_id: targetUserId,
          role_id: role.id,
          granted_by_user_id: adminUserId,
        })),
      });
      await this.auditService.log({
        client: tx,
        actorUserId: adminUserId,
        action: 'user.roles_updated',
        entityType: 'user',
        entityId: targetUserId,
        ipAddress: ip,
        userAgent,
        beforeData: { profiles: currentProfiles },
        afterData: { profiles: uniqueProfiles },
      });
    });

    const updated = await this.findUserWithAccess(targetUserId);
    return { user: toPublicUser(updated) };
  }

  async updateUserStatus(
    adminUserId: string,
    targetUserId: string,
    status: UserStatusValue,
    ip: string | null,
    userAgent: string | null,
  ): Promise<{ user: PublicUser }> {
    const target = await this.findUserWithAccessOrNull(targetUserId);
    if (!target) throw new NotFoundException('Usuário não encontrado.');

    if (targetUserId === adminUserId && status !== 'active') {
      throw new BadRequestException('Não é possível desativar a própria conta por este endpoint.');
    }

    const targetProfiles = mapRoleSlugsToProfiles(
      target.user_roles_user_roles_user_idTousers.map((userRole) => userRole.roles.slug),
    );
    if (status !== 'active' && target.status === 'active' && targetProfiles.includes('SUPER_ADMIN')) {
      const activeSuperAdmins = await this.countActiveSuperAdmins();
      if (activeSuperAdmins <= 1) {
        throw new BadRequestException('Não é possível desativar o último SUPER_ADMIN ativo.');
      }
    }

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.users.update({ where: { id: targetUserId }, data: { status } });
      if (status !== 'active') {
        await tx.user_sessions.updateMany({
          where: { user_id: targetUserId, revoked_at: null },
          data: { revoked_at: now },
        });
      }
      await this.auditService.log({
        client: tx,
        actorUserId: adminUserId,
        action: 'user.status_updated',
        entityType: 'user',
        entityId: targetUserId,
        ipAddress: ip,
        userAgent,
        beforeData: { status: target.status },
        afterData: { status },
      });
    });

    const updated = await this.findUserWithAccess(targetUserId);
    return { user: toPublicUser(updated) };
  }

  async listStoreInvitations(userId: string) {
    const invitations = await this.prisma.store_members.findMany({
      where: { user_id: userId, status: 'invited' },
      orderBy: { created_at: 'desc' },
      include: {
        stores: { select: { id: true, name: true, slug: true } },
        store_roles: {
          include: {
            store_role_permissions: { include: { permissions: true } },
          },
        },
      },
    });
    return {
      items: invitations.map((inv) => ({
        memberId: inv.id,
        storeId: inv.store_id,
        storeName: inv.stores.name,
        storeSlug: inv.stores.slug,
        status: inv.status,
        role: {
          id: inv.store_roles.id,
          slug: inv.store_roles.slug,
          name: inv.store_roles.name,
          permissions: inv.store_roles.store_role_permissions
            .map((p) => p.permissions.slug)
            .sort(),
        },
        invitedAt: inv.created_at,
      })),
    };
  }

  async respondToStoreInvitation(
    userId: string,
    memberId: string,
    accept: boolean,
    ip: string | null,
    userAgent: string | null,
  ) {
    const member = await this.prisma.store_members.findUnique({
      where: { id: memberId },
      include: {
        stores: { select: { id: true, name: true } },
        store_roles: { select: { id: true, slug: true, name: true } },
      },
    });
    if (!member || member.user_id !== userId) {
      throw new NotFoundException('Convite não encontrado.');
    }
    if (member.status !== 'invited') {
      throw new BadRequestException('Este convite já foi respondido ou não está pendente.');
    }

    const nextStatus = accept ? 'active' : 'removed';
    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.store_members.update({
        where: { id: member.id },
        data: {
          status: nextStatus,
          ...(accept ? { joined_at: new Date() } : {}),
        },
      });
      await this.auditService.log({
        client: tx,
        actorUserId: userId,
        storeId: member.store_id,
        action: accept ? 'store.member_invitation_accepted' : 'store.member_invitation_declined',
        entityType: 'store_member',
        entityId: member.id,
        ipAddress: ip,
        userAgent,
        beforeData: { status: member.status },
        afterData: { status: saved.status },
      });
      return saved;
    });

    return {
      memberId: updated.id,
      storeId: updated.store_id,
      storeName: member.stores.name,
      status: updated.status,
      joinedAt: updated.joined_at,
    };
  }

  private async findUserWithAccess(userId: string): Promise<UserWithAccess> {
    const user = await this.findUserWithAccessOrNull(userId);
    if (!user) throw new UnauthorizedException('Usuário não encontrado.');
    return user;
  }

  private async findUserWithAccessOrNull(userId: string): Promise<UserWithAccess | null> {
    const user = await this.prisma.users.findUnique({
      where: { id: userId },
      include: userWithAccessInclude,
    });
    if (!user || user.deleted_at !== null) return null;
    return user;
  }

  private async countActiveSuperAdmins(): Promise<number> {
    return this.prisma.users.count({
      where: {
        status: 'active',
        deleted_at: null,
        user_roles_user_roles_user_idTousers: {
          some: {
            roles: { slug: PROFILE_TO_ROLE_SLUG.SUPER_ADMIN },
          },
        },
      },
    });
  }
}
