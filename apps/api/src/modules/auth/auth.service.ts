import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { PROFILE_TO_ROLE_SLUG } from '../../common/auth.constants';
import { hashPassword, verifyPassword } from '../../common/utils/password.util';
import { normalizeEmail, normalizePhone } from '../../common/utils/request.util';
import { PHONE_MESSAGE } from '../../common/validation.constants';
import { generateOpaqueToken, hashToken, parseRefreshToken, safeEqualStrings } from '../../common/utils/token.util';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { LoginDto } from './dto/login.dto';
import { LogoutDto } from './dto/logout.dto';
import { RegisterDto } from './dto/register.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { PublicUser, toPublicUser, userWithAccessInclude, UserWithAccess } from '../users/user.presenter';

export interface AuthTokensResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  refreshExpiresAt: Date;
  user: PublicUser;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private dummyHashPromise: Promise<string> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
    private readonly mailService: MailService,
  ) {}

  async register(dto: RegisterDto, ip: string | null, userAgent: string | null): Promise<{ user: PublicUser }> {
    if (dto.password !== dto.confirmPassword) {
      throw new BadRequestException('As senhas não conferem.');
    }

    const email = normalizeEmail(dto.email);
    const phone = dto.phone ? normalizePhone(dto.phone) : null;
    if (dto.phone && !phone) {
      throw new BadRequestException(PHONE_MESSAGE);
    }

    const existing = await this.prisma.users.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('Este e-mail já está cadastrado.');
    }

    const customerRole = await this.prisma.roles.findUnique({
      where: { slug: PROFILE_TO_ROLE_SLUG.CUSTOMER },
    });
    if (!customerRole) {
      throw new ServiceUnavailableException('Perfis de usuário não configurados. Execute o seed do banco de dados.');
    }

    const passwordHash = await hashPassword(dto.password);
    const now = new Date();
    const termsVersion = this.configService.get<string>('TERMS_VERSION') ?? '2026-12-22';
    const privacyVersion = this.configService.get<string>('PRIVACY_POLICY_VERSION') ?? '2026-12-22';

    let created: { id: string };
    try {
      created = await this.prisma.$transaction(async (tx) => {
        const user = await tx.users.create({
          data: {
            email,
            password_hash: passwordHash,
            full_name: dto.fullName.trim(),
            phone,
            password_changed_at: now,
          },
        });

        await tx.user_roles.create({
          data: {
            user_id: user.id,
            role_id: customerRole.id,
          },
        });

        await tx.consents.createMany({
          data: [
            {
              user_id: user.id,
              type: 'terms_of_use',
              document_version: termsVersion,
              granted: true,
              granted_at: now,
              ip_address: ip,
              user_agent: userAgent,
            },
            {
              user_id: user.id,
              type: 'privacy_policy',
              document_version: privacyVersion,
              granted: true,
              granted_at: now,
              ip_address: ip,
              user_agent: userAgent,
            },
          ],
        });

        await tx.customer_profiles.create({ data: { user_id: user.id } });
        await tx.customer_preferences.create({ data: { user_id: user.id } });

        await this.auditService.log({
          client: tx,
          actorUserId: user.id,
          action: 'auth.register',
          entityType: 'user',
          entityId: user.id,
          ipAddress: ip,
          userAgent,
          metadata: { profiles: ['CUSTOMER'], termsVersion, privacyVersion },
        });

        return user;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Este e-mail já está cadastrado.');
      }
      throw error;
    }

    const fullUser = await this.findUserWithAccess(created.id);
    return { user: toPublicUser(fullUser) };
  }

  async login(dto: LoginDto, ip: string | null, userAgent: string | null): Promise<AuthTokensResponse> {
    const email = normalizeEmail(dto.email);
    await this.assertLoginNotBlocked(email, ip, userAgent);

    const user = await this.prisma.users.findUnique({
      where: { email },
      include: userWithAccessInclude,
    });

    let passwordValid = false;
    if (user) {
      passwordValid = await verifyPassword(user.password_hash, dto.password);
    } else {
      const dummyHash = await this.getDummyHash();
      await verifyPassword(dummyHash, dto.password);
    }

    if (!user || user.deleted_at !== null || !passwordValid) {
      await this.prisma.login_attempts.create({
        data: { email, ip_address: ip, success: false },
      });
      await this.auditService.logSafely({
        actorUserId: user?.id ?? null,
        action: 'auth.login_failed',
        entityType: user ? 'user' : null,
        entityId: user?.id ?? null,
        ipAddress: ip,
        userAgent,
        result: 'failure',
        reason: 'invalid_credentials',
        metadata: { email },
      });
      throw new UnauthorizedException('E-mail ou senha inválidos.');
    }

    if (user.status !== 'active') {
      await this.auditService.logSafely({
        actorUserId: user.id,
        action: 'auth.login_blocked',
        entityType: 'user',
        entityId: user.id,
        ipAddress: ip,
        userAgent,
        result: 'denied',
        reason: `status_${user.status}`,
        metadata: { status: user.status },
      });
      throw new ForbiddenException('Conta indisponível. Entre em contato com o suporte.');
    }

    const tokens = await this.createSessionAndTokens(user, ip, userAgent);
    await this.prisma.login_attempts.create({
      data: { email, ip_address: ip, success: true },
    });
    return tokens;
  }

  async refresh(refreshToken: string, ip: string | null, userAgent: string | null): Promise<AuthTokensResponse> {
    const parsed = parseRefreshToken(refreshToken);
    if (!parsed) throw new UnauthorizedException('Sessão inválida ou expirada.');

    const session = await this.prisma.user_sessions.findUnique({
      where: { id: parsed.sessionId },
      include: { users: { include: userWithAccessInclude } },
    });
    if (!session) throw new UnauthorizedException('Sessão inválida ou expirada.');

    const providedHash = hashToken(parsed.secret);
    if (!safeEqualStrings(providedHash, session.refresh_token_hash)) {
      const now = new Date();
      await this.prisma.user_sessions.updateMany({
        where: { family_id: session.family_id, revoked_at: null },
        data: { revoked_at: now },
      });
      await this.auditService.logSafely({
        actorUserId: session.user_id,
        action: 'auth.refresh_reuse_detected',
        entityType: 'user_session',
        entityId: session.id,
        ipAddress: ip,
        userAgent,
        result: 'denied',
        reason: 'refresh_token_reuse',
        metadata: { familyId: session.family_id },
      });
      throw new UnauthorizedException('Sessão inválida ou expirada.');
    }

    const now = new Date();
    if (session.revoked_at !== null || session.expires_at <= now) {
      throw new UnauthorizedException('Sessão inválida ou expirada.');
    }
    if (!session.users || session.users.deleted_at !== null) {
      throw new UnauthorizedException('Sessão inválida ou expirada.');
    }
    if (session.users.status !== 'active') {
      throw new ForbiddenException('Conta indisponível. Entre em contato com o suporte.');
    }

    const newSecret = generateOpaqueToken();
    const newHash = hashToken(newSecret);
    await this.prisma.user_sessions.update({
      where: { id: session.id },
      data: {
        refresh_token_hash: newHash,
        last_used_at: now,
      },
    });

    const accessToken = await this.signAccessToken(session.user_id, session.id);
    return {
      accessToken,
      refreshToken: `${session.id}.${newSecret}`,
      tokenType: 'Bearer',
      expiresIn: this.getAccessTtlSeconds(),
      refreshExpiresAt: session.expires_at,
      user: toPublicUser(session.users),
    };
  }

  async logout(
    user: AuthenticatedUser,
    dto: LogoutDto,
    ip: string | null,
    userAgent: string | null,
  ): Promise<{ message: string }> {
    const now = new Date();
    const sessionIds = new Set<string>([user.sessionId]);

    if (dto.refreshToken) {
      const parsed = parseRefreshToken(dto.refreshToken);
      if (parsed) {
        const session = await this.prisma.user_sessions.findUnique({ where: { id: parsed.sessionId } });
        if (session && session.user_id === user.id) {
          sessionIds.add(session.id);
        }
      }
    }

    await this.prisma.user_sessions.updateMany({
      where: { id: { in: [...sessionIds] }, user_id: user.id, revoked_at: null },
      data: { revoked_at: now },
    });

    await this.auditService.logSafely({
      actorUserId: user.id,
      action: 'auth.logout',
      entityType: 'user',
      entityId: user.id,
      ipAddress: ip,
      userAgent,
      metadata: { sessionIds: [...sessionIds] },
    });

    return { message: 'Sessão encerrada com sucesso.' };
  }

  async logoutAll(
    user: AuthenticatedUser,
    ip: string | null,
    userAgent: string | null,
  ): Promise<{ message: string }> {
    const now = new Date();
    const result = await this.prisma.user_sessions.updateMany({
      where: { user_id: user.id, revoked_at: null },
      data: { revoked_at: now },
    });
    await this.auditService.logSafely({
      actorUserId: user.id,
      action: 'auth.logout_all',
      entityType: 'user',
      entityId: user.id,
      ipAddress: ip,
      userAgent,
      metadata: { revokedSessions: result.count },
    });
    return { message: 'Todas as sessões foram encerradas.' };
  }

  async me(userId: string): Promise<{ user: PublicUser }> {
    const user = await this.findUserWithAccess(userId);
    return { user: toPublicUser(user) };
  }

  async forgotPassword(
    dto: ForgotPasswordDto,
    ip: string | null,
    userAgent: string | null,
  ): Promise<{ message: string }> {
    const email = normalizeEmail(dto.email);
    const user = await this.prisma.users.findUnique({ where: { email } });
    const genericMessage =
      'Se o e-mail informado estiver cadastrado, enviaremos as instruções para redefinição de senha.';

    if (user && user.deleted_at === null && user.status === 'active') {
      const token = generateOpaqueToken();
      const tokenHash = hashToken(token);
      const ttlMinutes = this.configService.get<number>('PASSWORD_RESET_TTL_MINUTES') ?? 30;
      const now = new Date();
      const expiresAt = new Date(now.getTime() + ttlMinutes * 60_000);

      await this.prisma.$transaction(async (tx) => {
        await tx.password_reset_tokens.updateMany({
          where: { user_id: user.id, used_at: null },
          data: { used_at: now },
        });
        await tx.password_reset_tokens.create({
          data: {
            user_id: user.id,
            token_hash: tokenHash,
            expires_at: expiresAt,
          },
        });
        await this.auditService.log({
          client: tx,
          actorUserId: user.id,
          action: 'auth.password_reset_requested',
          entityType: 'user',
          entityId: user.id,
          ipAddress: ip,
          userAgent,
          metadata: { expiresAt: expiresAt.toISOString() },
        });
      });

      try {
        await this.mailService.sendPasswordReset(user.email, user.full_name, token, ttlMinutes);
      } catch (error) {
        this.logger.error(
          `Falha ao enviar e-mail de recuperação para usuário ${user.id}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    } else {
      await this.auditService.logSafely({
        action: 'auth.password_reset_requested',
        ipAddress: ip,
        userAgent,
        metadata: { matched: false },
      });
    }

    return { message: genericMessage };
  }

  async resetPassword(
    dto: ResetPasswordDto,
    ip: string | null,
    userAgent: string | null,
  ): Promise<{ message: string }> {
    if (dto.newPassword !== dto.confirmNewPassword) {
      throw new BadRequestException('As senhas não conferem.');
    }

    const tokenHash = hashToken(dto.token);
    const record = await this.prisma.password_reset_tokens.findUnique({
      where: { token_hash: tokenHash },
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

    const newPasswordHash = await hashPassword(dto.newPassword);

    await this.prisma.$transaction(async (tx) => {
      const marked = await tx.password_reset_tokens.updateMany({
        where: { id: record.id, used_at: null, expires_at: { gt: now } },
        data: { used_at: now },
      });
      if (marked.count !== 1) {
        throw new BadRequestException('Token inválido ou expirado.');
      }

      await tx.password_reset_tokens.updateMany({
        where: { user_id: record.user_id, used_at: null },
        data: { used_at: now },
      });

      await tx.users.update({
        where: { id: record.user_id },
        data: {
          password_hash: newPasswordHash,
          password_changed_at: now,
        },
      });

      await tx.user_sessions.updateMany({
        where: { user_id: record.user_id, revoked_at: null },
        data: { revoked_at: now },
      });

      await tx.email_change_tokens.updateMany({
        where: { user_id: record.user_id, used_at: null },
        data: { used_at: now },
      });

      await this.auditService.log({
        client: tx,
        actorUserId: record.user_id,
        action: 'auth.password_reset_completed',
        entityType: 'user',
        entityId: record.user_id,
        ipAddress: ip,
        userAgent,
      });
    });

    return { message: 'Senha redefinida com sucesso. Faça login novamente.' };
  }

  private async createSessionAndTokens(
    user: UserWithAccess,
    ip: string | null,
    userAgent: string | null,
  ): Promise<AuthTokensResponse> {
    const secret = generateOpaqueToken();
    const refreshTtlDays = this.configService.get<number>('REFRESH_TOKEN_TTL_DAYS') ?? 30;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + refreshTtlDays * 24 * 60 * 60 * 1000);

    const session = await this.prisma.$transaction(async (tx) => {
      const created = await tx.user_sessions.create({
        data: {
          user_id: user.id,
          refresh_token_hash: hashToken(secret),
          user_agent: userAgent,
          ip_address: ip,
          expires_at: expiresAt,
        },
      });
      await tx.users.update({
        where: { id: user.id },
        data: { last_login_at: now },
      });
      await this.auditService.log({
        client: tx,
        actorUserId: user.id,
        action: 'auth.login',
        entityType: 'user',
        entityId: user.id,
        ipAddress: ip,
        userAgent,
        metadata: { sessionId: created.id },
      });
      return created;
    });

    const accessToken = await this.signAccessToken(user.id, session.id);
    const freshUser = await this.findUserWithAccess(user.id);
    return {
      accessToken,
      refreshToken: `${session.id}.${secret}`,
      tokenType: 'Bearer',
      expiresIn: this.getAccessTtlSeconds(),
      refreshExpiresAt: session.expires_at,
      user: toPublicUser(freshUser),
    };
  }

  private async signAccessToken(userId: string, sessionId: string): Promise<string> {
    return this.jwtService.signAsync(
      { sub: userId, sid: sessionId, typ: 'access', jti: randomUUID() },
      { expiresIn: this.getAccessTtlSeconds() },
    );
  }

  private getAccessTtlSeconds(): number {
    return this.configService.get<number>('JWT_ACCESS_TTL_SECONDS') ?? 900;
  }

  private async assertLoginNotBlocked(
    email: string,
    ip: string | null,
    userAgent: string | null,
  ): Promise<void> {
    const windowMinutes = this.configService.get<number>('LOGIN_ATTEMPT_WINDOW_MINUTES') ?? 15;
    const maxPerEmail = this.configService.get<number>('LOGIN_MAX_FAILED_ATTEMPTS') ?? 5;
    const maxPerIp = this.configService.get<number>('LOGIN_MAX_FAILED_ATTEMPTS_PER_IP') ?? 20;
    const windowStart = new Date(Date.now() - windowMinutes * 60_000);

    const [emailFailures, ipFailures] = await Promise.all([
      this.prisma.login_attempts.count({
        where: { email, success: false, attempted_at: { gte: windowStart } },
      }),
      ip
        ? this.prisma.login_attempts.count({
            where: { ip_address: ip, success: false, attempted_at: { gte: windowStart } },
          })
        : Promise.resolve(0),
    ]);

    if (emailFailures >= maxPerEmail || ipFailures >= maxPerIp) {
      await this.auditService.logSafely({
        action: 'auth.login_blocked',
        ipAddress: ip,
        userAgent,
        result: 'denied',
        reason: 'rate_limit',
        metadata: { email, emailFailures, ipFailures },
      });
      throw new HttpException(
        'Muitas tentativas de login. Tente novamente mais tarde.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private async findUserWithAccess(userId: string): Promise<UserWithAccess> {
    const user = await this.prisma.users.findUnique({
      where: { id: userId },
      include: userWithAccessInclude,
    });
    if (!user || user.deleted_at !== null) {
      throw new UnauthorizedException('Usuário não encontrado.');
    }
    return user;
  }

  private getDummyHash(): Promise<string> {
    if (!this.dummyHashPromise) {
      this.dummyHashPromise = hashPassword('senha-ficticia-para-tempo-constante-123');
    }
    return this.dummyHashPromise;
  }
}
