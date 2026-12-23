import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createHash } from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';
import { hashPassword } from '../src/common/utils/password.util';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const jwt = require('jsonwebtoken');

const JWT_SECRET = 'test-only-jwt-signing-key-0123456789abcdef0123456789abcdef';
const PASSWORD = 'SenhaForte123';
const NEW_PASSWORD = 'NovaSenhaForte456';

function sha256(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

describe('Autenticação e gerenciamento de usuários (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let httpServer: any;
  let outboxDir: string;
  let counter = 0;

  const api = () => request(httpServer);

  function uniqueEmail(prefix: string): string {
    counter += 1;
    return `${prefix}.${Date.now()}.${counter}@teste.local`;
  }

  function registrationBody(email: string, overrides: Record<string, unknown> = {}) {
    return {
      fullName: 'Usuário de Teste',
      email,
      phone: '(11) 99999-0001',
      password: PASSWORD,
      confirmPassword: PASSWORD,
      acceptTerms: true,
      acceptPrivacyPolicy: true,
      ...overrides,
    };
  }

  function register(email: string, overrides: Record<string, unknown> = {}) {
    return api().post('/api/auth/register').send(registrationBody(email, overrides));
  }

  function login(email: string, password = PASSWORD) {
    return api().post('/api/auth/login').send({ email, password });
  }

  function bearer(token: string) {
    return { Authorization: `Bearer ${token}` };
  }

  function clearOutbox(): void {
    if (!fs.existsSync(outboxDir)) return;
    for (const file of fs.readdirSync(outboxDir)) {
      fs.rmSync(path.join(outboxDir, file), { force: true });
    }
  }

  function readMails(to?: string): Array<Record<string, unknown>> {
    if (!fs.existsSync(outboxDir)) return [];
    return fs
      .readdirSync(outboxDir)
      .filter((file) => file.endsWith('.json'))
      .map((file) => JSON.parse(fs.readFileSync(path.join(outboxDir, file), 'utf8')) as Record<string, unknown>)
      .filter((mail) => !to || mail.to === to)
      .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  }

  function extractToken(mail: Record<string, unknown>): string {
    const match = /token=([A-Za-z0-9_-]+)/.exec(String(mail.text ?? ''));
    if (!match) throw new Error('Token não encontrado no e-mail de teste.');
    return match[1];
  }

  async function createSuperAdmin(email: string, password = PASSWORD): Promise<string> {
    const role = await prisma.roles.findUniqueOrThrow({ where: { slug: 'super_admin' } });
    const user = await prisma.users.create({
      data: {
        email,
        password_hash: await hashPassword(password),
        full_name: 'Superadministrador de Teste',
        status: 'active',
        password_changed_at: new Date(),
      },
    });
    await prisma.user_roles.create({
      data: { user_id: user.id, role_id: role.id, granted_by_user_id: user.id },
    });
    return user.id;
  }

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) {
      throw new Error('Defina DATABASE_URL apontando para um banco de teste antes de executar os testes.');
    }

    outboxDir = process.env.MAIL_OUTBOX_DIR as string;
    fs.mkdirSync(outboxDir, { recursive: true });

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();

    prisma = app.get(PrismaService);
    httpServer = app.getHttpServer();

    await prisma.$executeRawUnsafe(`
      TRUNCATE TABLE
        audit_logs,
        login_attempts,
        email_change_tokens,
        password_reset_tokens,
        user_sessions,
        consents,
        data_requests,
        customer_profiles,
        customer_preferences,
        user_roles,
        users
      CASCADE
    `);
    clearOutbox();

    const roles = await prisma.roles.findMany();
    if (roles.length !== 5) {
      throw new Error('Banco de teste sem seed de papéis. Execute prisma/seed.sql antes dos testes.');
    }
  });

  afterAll(async () => {
    if (app) await app.close();
    if (outboxDir && fs.existsSync(outboxDir)) {
      fs.rmSync(outboxDir, { recursive: true, force: true });
    }
  });

  test('health público responde com banco disponível', async () => {
    const response = await api().get('/api/health').expect(200);
    expect(response.body.status).toBe('ok');
    expect(response.body.database).toBe('ok');
  });

  describe('Cadastro', () => {
    const mainEmail = 'cliente.principal@teste.local';

    test('cadastro válido cria usuário cliente, consentimentos e hash seguro', async () => {
      const response = await register(mainEmail, {
        fullName: 'Cliente Principal',
        phone: '(11) 99999-0001',
      }).expect(201);

      expect(response.body.user).toMatchObject({
        email: mainEmail,
        fullName: 'Cliente Principal',
        phone: '+5511999990001',
        profiles: ['CUSTOMER'],
      });
      expect(response.body.user.permissions).toEqual(
        expect.arrayContaining(['users.read_self', 'stores.read_public', 'orders.read_own']),
      );
      expect(response.body.user.password_hash).toBeUndefined();
      expect(response.body.user.password).toBeUndefined();
      expect(response.body.user).not.toHaveProperty('passwordHash');

      const user = await prisma.users.findUniqueOrThrow({
        where: { email: mainEmail },
        include: {
          user_roles_user_roles_user_idTousers: { include: { roles: true } },
          consents: true,
          customer_profiles: true,
          customer_preferences: true,
        },
      });
      expect(user.password_hash).toMatch(/^\$argon2id\$/);
      expect(user.password_hash).not.toBe(PASSWORD);
      expect(user.status).toBe('active');
      expect(user.password_changed_at).not.toBeNull();
      expect(user.user_roles_user_roles_user_idTousers.map((item) => item.roles.slug)).toEqual(['customer']);
      expect(user.consents.map((consent) => consent.type).sort()).toEqual(['privacy_policy', 'terms_of_use']);
      expect(user.consents.every((consent) => consent.granted && consent.document_version === '2026-12-22')).toBe(true);
      expect(user.customer_profiles).not.toBeNull();
      expect(user.customer_preferences).not.toBeNull();

      const audit = await prisma.audit_logs.findFirst({ where: { action: 'auth.register', actor_user_id: user.id } });
      expect(audit).not.toBeNull();
    });

    test('cadastro inválido rejeita dados incompletos, senha fraca, termos recusados e campos indevidos', async () => {
      const email = uniqueEmail('invalido');

      await register(email, { acceptTerms: false }).expect(400);
      await register(email, { acceptPrivacyPolicy: false }).expect(400);
      await register(email, { password: '123', confirmPassword: '123' }).expect(400);
      await register(email, { confirmPassword: 'OutraSenha123' }).expect(400);
      await register(email, { email: 'email-invalido' }).expect(400);
      await register(email, { fullName: 'A' }).expect(400);
      await register(email, { phone: 'abc' }).expect(400);
      await register(email, { profiles: ['SUPER_ADMIN'] }).expect(400);
      await register(email, { status: 'active' }).expect(400);

      expect(await prisma.users.count({ where: { email } })).toBe(0);
    });

    test('e-mail duplicado é rejeitado sem diferenciar maiúsculas/minúsculas', async () => {
      const email = 'duplicado@teste.local';
      await register(email).expect(201);

      const response = await register(email.toUpperCase()).expect(409);
      expect(response.body.message).toBe('Este e-mail já está cadastrado.');
      expect(await prisma.users.count({ where: { email } })).toBe(1);
    });
  });

  describe('Login, sessão e renovação', () => {
    const email = 'sessao@teste.local';
    let userId: string;

    beforeAll(async () => {
      const response = await register(email, { fullName: 'Usuário Sessão' }).expect(201);
      userId = response.body.user.id;
    });

    test('login incorreto e e-mail inexistente retornam a mesma mensagem genérica', async () => {
      const wrongPassword = await login(email, 'SenhaErrada999').expect(401);
      const unknownEmail = await login('nao-existe@teste.local', PASSWORD).expect(401);

      expect(wrongPassword.body.message).toBe('E-mail ou senha inválidos.');
      expect(unknownEmail.body.message).toBe('E-mail ou senha inválidos.');
      expect(wrongPassword.body.accessToken).toBeUndefined();
      expect(unknownEmail.body.accessToken).toBeUndefined();
      expect(JSON.stringify(wrongPassword.body)).not.toContain('SenhaErrada999');
      expect(JSON.stringify(unknownEmail.body)).not.toContain(PASSWORD);
      expect(wrongPassword.headers['cache-control']).toBe('no-store');
      expect(wrongPassword.headers['x-powered-by']).toBeUndefined();

      const attempts = await prisma.login_attempts.findMany({ where: { email, success: false } });
      expect(attempts.length).toBeGreaterThanOrEqual(1);
    });

    test('login correto cria sessão, tokens e permite consultar o próprio perfil', async () => {
      const response = await login(email).expect(200);

      expect(response.body).toMatchObject({
        tokenType: 'Bearer',
        expiresIn: 900,
        user: { id: userId, email, profiles: ['CUSTOMER'] },
      });
      expect(typeof response.body.accessToken).toBe('string');
      expect(typeof response.body.refreshToken).toBe('string');
      expect(response.body.user.password_hash).toBeUndefined();
      expect(response.body.user.password).toBeUndefined();
      expect(response.headers['cache-control']).toBe('no-store');
      expect(response.headers['pragma']).toBe('no-cache');
      expect(response.headers['x-powered-by']).toBeUndefined();
      expect(JSON.stringify(response.body)).not.toContain(PASSWORD);

      const sessionId = response.body.refreshToken.split('.')[0];
      const session = await prisma.user_sessions.findUniqueOrThrow({ where: { id: sessionId } });
      expect(session.user_id).toBe(userId);
      expect(session.revoked_at).toBeNull();
      expect(session.refresh_token_hash).toBe(sha256(response.body.refreshToken.split('.')[1]));
      expect(session.refresh_token_hash).not.toContain(response.body.refreshToken);

      const user = await prisma.users.findUniqueOrThrow({ where: { id: userId } });
      expect(user.last_login_at).not.toBeNull();

      const me = await api().get('/api/auth/me').set(bearer(response.body.accessToken)).expect(200);
      expect(me.body.user).toMatchObject({ id: userId, email, profiles: ['CUSTOMER'] });
      expect(me.headers['cache-control']).toBe('no-store');
      expect(JSON.stringify(me.body)).not.toContain('password');

      const usersMe = await api().get('/api/users/me').set(bearer(response.body.accessToken)).expect(200);
      expect(usersMe.body.user.email).toBe(email);

      const audit = await prisma.audit_logs.findFirst({ where: { action: 'auth.login', actor_user_id: userId } });
      expect(audit).not.toBeNull();
    });

    test('renovação rotaciona o token e detecta reutilização de token antigo', async () => {
      const initial = await login(email).expect(200);
      const oldRefresh = initial.body.refreshToken;

      const rotated = await api().post('/api/auth/refresh').send({ refreshToken: oldRefresh }).expect(200);
      expect(rotated.body.refreshToken).not.toBe(oldRefresh);
      expect(rotated.body.accessToken).not.toBe(initial.body.accessToken);
      expect(rotated.body.user.email).toBe(email);

      await api().get('/api/auth/me').set(bearer(rotated.body.accessToken)).expect(200);

      // Reutilização do refresh antigo revoga toda a família de sessões.
      await api().post('/api/auth/refresh').send({ refreshToken: oldRefresh }).expect(401);
      await api().post('/api/auth/refresh').send({ refreshToken: rotated.body.refreshToken }).expect(401);
      await api().get('/api/auth/me').set(bearer(rotated.body.accessToken)).expect(401);

      const reuseAudit = await prisma.audit_logs.findFirst({
        where: { action: 'auth.refresh_reuse_detected', actor_user_id: userId },
      });
      expect(reuseAudit).not.toBeNull();
    });

    test('logout revoga a sessão e invalida access e refresh tokens', async () => {
      const session = await login(email).expect(200);

      await api()
        .post('/api/auth/logout')
        .set(bearer(session.body.accessToken))
        .send({ refreshToken: session.body.refreshToken })
        .expect(200);

      await api().get('/api/auth/me').set(bearer(session.body.accessToken)).expect(401);
      await api().post('/api/auth/refresh').send({ refreshToken: session.body.refreshToken }).expect(401);

      const sessionId = session.body.refreshToken.split('.')[0];
      const stored = await prisma.user_sessions.findUniqueOrThrow({ where: { id: sessionId } });
      expect(stored.revoked_at).not.toBeNull();
    });

    test('sessão expirada é rejeitada para access token e refresh token', async () => {
      const session = await login(email).expect(200);
      const sessionId = session.body.refreshToken.split('.')[0];

      await prisma.user_sessions.update({
        where: { id: sessionId },
        data: { expires_at: new Date(Date.now() - 60_000) },
      });

      await api().get('/api/auth/me').set(bearer(session.body.accessToken)).expect(401);
      await api().post('/api/auth/refresh').send({ refreshToken: session.body.refreshToken }).expect(401);

      const validSession = await login(email).expect(200);
      const validSessionId = validSession.body.refreshToken.split('.')[0];
      const expiredJwt = jwt.sign(
        { sub: userId, sid: validSessionId, typ: 'access' },
        JWT_SECRET,
        { expiresIn: -60 },
      );
      await api().get('/api/auth/me').set(bearer(expiredJwt)).expect(401);
    });

    test('bloqueia tentativas abusivas de login por conta', async () => {
      const lockEmail = 'bloqueio@teste.local';
      await register(lockEmail).expect(201);

      for (let attempt = 1; attempt <= 5; attempt += 1) {
        await login(lockEmail, 'SenhaErrada999').expect(401);
      }

      const blocked = await login(lockEmail, 'SenhaErrada999').expect(429);
      expect(blocked.body.message).toBe('Muitas tentativas de login. Tente novamente mais tarde.');

      // Mesmo com a senha correta, a conta permanece temporariamente bloqueada.
      await login(lockEmail, PASSWORD).expect(429);

      const failures = await prisma.login_attempts.count({ where: { email: lockEmail, success: false } });
      expect(failures).toBe(5);

      const audit = await prisma.audit_logs.findFirst({ where: { action: 'auth.login_blocked' } });
      expect(audit).not.toBeNull();
    });
  });

  describe('Recuperação de senha', () => {
    const email = 'recuperacao@teste.local';

    beforeAll(async () => {
      await register(email, { fullName: 'Usuário Recuperação' }).expect(201);
    });

    test('solicitação para e-mail cadastrado e não cadastrado tem resposta genérica e envia token apenas para cadastrado', async () => {
      clearOutbox();
      const known = await api().post('/api/auth/forgot-password').send({ email }).expect(202);
      const unknownEmail = 'desconhecido@teste.local';
      const unknown = await api().post('/api/auth/forgot-password').send({ email: unknownEmail }).expect(202);

      expect(known.body.message).toBe(unknown.body.message);
      expect(known.body.message).toContain('Se o e-mail informado estiver cadastrado');
      expect(JSON.stringify(known.body)).not.toContain('token');

      const mails = readMails(email);
      expect(mails).toHaveLength(1);
      expect(mails[0].template).toBe('password_reset');
      const token = extractToken(mails[0]);
      expect(readMails(unknownEmail)).toHaveLength(0);

      const stored = await prisma.password_reset_tokens.findUniqueOrThrow({
        where: { token_hash: sha256(token) },
      });
      expect(stored.used_at).toBeNull();
      expect(stored.expires_at.getTime()).toBeGreaterThan(Date.now());
    });

    test('token anterior é invalidado ao solicitar novo, token inválido falha e uso único funciona', async () => {
      const user = await prisma.users.findUniqueOrThrow({ where: { email } });
      const oldSession = await login(email).expect(200);

      clearOutbox();
      await api().post('/api/auth/forgot-password').send({ email }).expect(202);
      const firstToken = extractToken(readMails(email)[0]);

      clearOutbox();
      await api().post('/api/auth/forgot-password').send({ email }).expect(202);
      const secondToken = extractToken(readMails(email)[0]);
      expect(secondToken).not.toBe(firstToken);

      // Token anterior foi invalidado.
      await api()
        .post('/api/auth/reset-password')
        .send({ token: firstToken, newPassword: NEW_PASSWORD, confirmNewPassword: NEW_PASSWORD })
        .expect(400);

      // Token inexistente.
      await api()
        .post('/api/auth/reset-password')
        .send({ token: 'token-inexistente-com-tamanho-suficiente-para-validacao', newPassword: NEW_PASSWORD, confirmNewPassword: NEW_PASSWORD })
        .expect(400);

      // Confirmação divergente não consome o token.
      await api()
        .post('/api/auth/reset-password')
        .send({ token: secondToken, newPassword: NEW_PASSWORD, confirmNewPassword: 'OutraSenhaForte789' })
        .expect(400);

      const reset = await api()
        .post('/api/auth/reset-password')
        .send({ token: secondToken, newPassword: NEW_PASSWORD, confirmNewPassword: NEW_PASSWORD })
        .expect(200);
      expect(reset.body.message).toContain('Senha redefinida');

      // Token usado não pode ser reutilizado.
      await api()
        .post('/api/auth/reset-password')
        .send({ token: secondToken, newPassword: 'OutraSenhaForte789', confirmNewPassword: 'OutraSenhaForte789' })
        .expect(400);

      const stored = await prisma.password_reset_tokens.findUniqueOrThrow({
        where: { token_hash: sha256(secondToken) },
      });
      expect(stored.used_at).not.toBeNull();

      // Sessões antigas foram encerradas.
      await api().get('/api/auth/me').set(bearer(oldSession.body.accessToken)).expect(401);

      // Senha antiga não funciona; nova senha funciona.
      await login(email, PASSWORD).expect(401);
      const newLogin = await login(email, NEW_PASSWORD).expect(200);
      expect(newLogin.body.user.id).toBe(user.id);
    });

    test('token de recuperação expirado é rejeitado', async () => {
      clearOutbox();
      await api().post('/api/auth/forgot-password').send({ email }).expect(202);
      const token = extractToken(readMails(email)[0]);

      await prisma.password_reset_tokens.update({
        where: { token_hash: sha256(token) },
        data: { expires_at: new Date(Date.now() - 60_000) },
      });

      const response = await api()
        .post('/api/auth/reset-password')
        .send({ token, newPassword: 'OutraSenhaForte789', confirmNewPassword: 'OutraSenhaForte789' })
        .expect(400);
      expect(response.body.message).toBe('Token inválido ou expirado.');
    });
  });

  describe('Perfil e dados do usuário', () => {
    const email = 'perfil@teste.local';
    let accessToken: string;
    let userId: string;

    beforeAll(async () => {
      const created = await register(email, { fullName: 'Nome Inicial' }).expect(201);
      userId = created.body.user.id;
      const session = await login(email).expect(200);
      accessToken = session.body.accessToken;
    });

    test('consulta dados próprios e atualiza nome, telefone e foto', async () => {
      const before = await api().get('/api/users/me').set(bearer(accessToken)).expect(200);
      expect(before.body.user).toMatchObject({ email, fullName: 'Nome Inicial', profiles: ['CUSTOMER'] });

      const updated = await api()
        .patch('/api/users/me')
        .set(bearer(accessToken))
        .send({
          fullName: 'Nome Atualizado',
          phone: '11988887777',
          avatarUrl: 'https://cdn.exemplo.local/avatar.png',
        })
        .expect(200);

      expect(updated.body.user).toMatchObject({
        fullName: 'Nome Atualizado',
        phone: '+5511988887777',
        avatarUrl: 'https://cdn.exemplo.local/avatar.png',
      });

      const stored = await prisma.users.findUniqueOrThrow({ where: { id: userId } });
      expect(stored.full_name).toBe('Nome Atualizado');
      expect(stored.phone).toBe('+5511988887777');
      expect(stored.avatar_url).toBe('https://cdn.exemplo.local/avatar.png');

      const audit = await prisma.audit_logs.findFirst({
        where: { action: 'user.profile_updated', actor_user_id: userId },
      });
      expect(audit).not.toBeNull();
    });

    test('não permite autoatribuir perfil administrativo nem alterar campos protegidos', async () => {
      await api()
        .patch('/api/users/me')
        .set(bearer(accessToken))
        .send({ profiles: ['SUPER_ADMIN'] })
        .expect(400);

      await api()
        .patch('/api/users/me')
        .set(bearer(accessToken))
        .send({ status: 'active' })
        .expect(400);

      await api()
        .patch('/api/users/me')
        .set(bearer(accessToken))
        .send({ avatarUrl: 'javascript:alert(1)' })
        .expect(400);

      await api().patch('/api/users/me').set(bearer(accessToken)).send({}).expect(400);

      const user = await prisma.users.findUniqueOrThrow({
        where: { id: userId },
        include: { user_roles_user_roles_user_idTousers: { include: { roles: true } } },
      });
      expect(user.user_roles_user_roles_user_idTousers.map((item) => item.roles.slug)).toEqual(['customer']);
    });
  });

  describe('Alteração de senha e e-mail', () => {
    test('alteração de senha exige senha atual e encerra sessões antigas', async () => {
      const email = 'senha@teste.local';
      await register(email).expect(201);
      const session = await login(email).expect(200);
      const token = session.body.accessToken;

      await api()
        .post('/api/users/me/password')
        .set(bearer(token))
        .send({ currentPassword: 'Errada123', newPassword: NEW_PASSWORD, confirmNewPassword: NEW_PASSWORD })
        .expect(400);

      await api()
        .post('/api/users/me/password')
        .set(bearer(token))
        .send({ currentPassword: PASSWORD, newPassword: NEW_PASSWORD, confirmNewPassword: 'Diferente123' })
        .expect(400);

      const changed = await api()
        .post('/api/users/me/password')
        .set(bearer(token))
        .send({ currentPassword: PASSWORD, newPassword: NEW_PASSWORD, confirmNewPassword: NEW_PASSWORD })
        .expect(200);
      expect(changed.body.message).toContain('Senha alterada');

      await api().get('/api/auth/me').set(bearer(token)).expect(401);
      await login(email, PASSWORD).expect(401);
      await login(email, NEW_PASSWORD).expect(200);
    });

    test('alteração de e-mail exige verificação no novo endereço e invalida sessões', async () => {
      const email = 'email.antigo@teste.local';
      const newEmail = 'email.novo@teste.local';
      const existingEmail = 'email.existente@teste.local';
      await register(existingEmail).expect(201);
      await register(email).expect(201);
      const session = await login(email).expect(200);
      const token = session.body.accessToken;

      await api()
        .patch('/api/users/me/email')
        .set(bearer(token))
        .send({ newEmail: 'outro@teste.local', currentPassword: 'Errada123' })
        .expect(400);

      await api()
        .patch('/api/users/me/email')
        .set(bearer(token))
        .send({ newEmail: email, currentPassword: PASSWORD })
        .expect(400);

      await api()
        .patch('/api/users/me/email')
        .set(bearer(token))
        .send({ newEmail: existingEmail, currentPassword: PASSWORD })
        .expect(409);

      clearOutbox();
      const requested = await api()
        .patch('/api/users/me/email')
        .set(bearer(token))
        .send({ newEmail, currentPassword: PASSWORD })
        .expect(202);
      expect(requested.body.message).toContain('link de confirmação');

      const mails = readMails(newEmail);
      expect(mails).toHaveLength(1);
      expect(mails[0].template).toBe('email_change');
      const changeToken = extractToken(mails[0]);

      // Antes da confirmação, o e-mail antigo continua valendo.
      expect(await prisma.users.count({ where: { email: newEmail } })).toBe(0);

      const confirmed = await api()
        .post('/api/auth/confirm-email-change')
        .send({ token: changeToken })
        .expect(200);
      expect(confirmed.body.message).toContain('E-mail alterado');

      // Token não pode ser reutilizado.
      await api().post('/api/auth/confirm-email-change').send({ token: changeToken }).expect(400);

      // Sessões antigas são encerradas e o login passa a usar o novo e-mail.
      await api().get('/api/auth/me').set(bearer(token)).expect(401);
      await login(email, PASSWORD).expect(401);
      const newLogin = await login(newEmail, PASSWORD).expect(200);
      expect(newLogin.body.user.email).toBe(newEmail);
      expect(newLogin.body.user.emailVerifiedAt).not.toBeNull();
    });

    test('solicitação de encerramento de conta exige senha e é registrada para análise', async () => {
      const email = 'encerramento@teste.local';
      const created = await register(email).expect(201);
      const session = await login(email).expect(200);
      const token = session.body.accessToken;

      await api()
        .post('/api/users/me/closure')
        .set(bearer(token))
        .send({ currentPassword: 'Errada123' })
        .expect(400);

      const requested = await api()
        .post('/api/users/me/closure')
        .set(bearer(token))
        .send({ currentPassword: PASSWORD, reason: 'Não utilizo mais o serviço.' })
        .expect(202);
      expect(requested.body.status).toBe('pending');
      expect(requested.body.requestId).toBeTruthy();

      const again = await api()
        .post('/api/users/me/closure')
        .set(bearer(token))
        .send({ currentPassword: PASSWORD })
        .expect(202);
      expect(again.body.requestId).toBe(requested.body.requestId);

      const requests = await prisma.data_requests.findMany({
        where: { user_id: created.body.user.id, type: 'deletion' },
      });
      expect(requests).toHaveLength(1);
      expect(requests[0].status).toBe('pending');
      expect(requests[0].description).toContain('Não utilizo');
    });
  });

  describe('Autorização, perfis e administração de usuários', () => {
    let customerEmail: string;
    let customerId: string;
    let customerToken: string;
    let adminId: string;
    let adminToken: string;

    beforeAll(async () => {
      customerEmail = 'cliente.autorizacao@teste.local';
      const created = await register(customerEmail).expect(201);
      customerId = created.body.user.id;
      customerToken = (await login(customerEmail).expect(200)).body.accessToken;

      const adminEmail = 'admin.autorizacao@teste.local';
      adminId = await createSuperAdmin(adminEmail);
      adminToken = (await login(adminEmail).expect(200)).body.accessToken;
    });

    test('exige autenticação e bloqueia acesso indevido a recursos administrativos', async () => {
      await api().get('/api/users/me').expect(401);
      await api().get('/api/users/me').set(bearer('token-invalido')).expect(401);
      await api().get('/api/auth/me').expect(401);

      await api().get('/api/users').set(bearer(customerToken)).expect(403);

      await api()
        .put(`/api/users/${customerId}/roles`)
        .set(bearer(customerToken))
        .send({ profiles: ['SUPER_ADMIN'] })
        .expect(403);

      await api()
        .patch(`/api/users/${customerId}/status`)
        .set(bearer(customerToken))
        .send({ status: 'suspended' })
        .expect(403);

      const roles = await prisma.user_roles.findMany({ where: { user_id: customerId } });
      expect(roles).toHaveLength(1);
    });

    test('administrador lista usuários sem expor dados sensíveis', async () => {
      const response = await api()
        .get('/api/users')
        .query({ search: 'cliente.autorizacao', page: 1, limit: 10 })
        .set(bearer(adminToken))
        .expect(200);

      expect(response.body.total).toBe(1);
      expect(response.body.items[0]).toMatchObject({ id: customerId, email: customerEmail });
      const serialized = JSON.stringify(response.body);
      expect(serialized).not.toContain('password_hash');
      expect(serialized).not.toContain('refresh_token_hash');
      expect(serialized).not.toContain('$argon2');
    });

    test('administrador atribui múltiplos perfis e o controle de acesso reflete o banco', async () => {
      const updated = await api()
        .put(`/api/users/${customerId}/roles`)
        .set(bearer(adminToken))
        .send({ profiles: ['CUSTOMER', 'COURIER'] })
        .expect(200);

      expect(updated.body.user.profiles.sort()).toEqual(['COURIER', 'CUSTOMER']);
      expect(updated.body.user.permissions).toEqual(
        expect.arrayContaining(['courier_deliveries.manage_own', 'orders.read_own']),
      );

      const me = await api().get('/api/auth/me').set(bearer(customerToken)).expect(200);
      expect(me.body.user.profiles.sort()).toEqual(['COURIER', 'CUSTOMER']);
      expect(me.body.user.permissions).toContain('courier_deliveries.manage_own');

      const roles = await prisma.user_roles.findMany({
        where: { user_id: customerId },
        include: { roles: true },
      });
      expect(roles.map((item) => item.roles.slug).sort()).toEqual(['courier', 'customer']);
      expect(roles.every((item) => item.granted_by_user_id === adminId)).toBe(true);

      const audit = await prisma.audit_logs.findFirst({
        where: { action: 'user.roles_updated', entity_id: customerId, actor_user_id: adminId },
      });
      expect(audit).not.toBeNull();
    });

    test('impede remover o último SUPER_ADMIN ativo e permite atribuição autorizada de SUPER_ADMIN', async () => {
      await api()
        .put(`/api/users/${adminId}/roles`)
        .set(bearer(adminToken))
        .send({ profiles: ['CUSTOMER'] })
        .expect(400);

      await api()
        .patch(`/api/users/${adminId}/status`)
        .set(bearer(adminToken))
        .send({ status: 'suspended' })
        .expect(400);

      // Atribuição autorizada de perfil administrativo por quem já é SUPER_ADMIN.
      const granted = await api()
        .put(`/api/users/${customerId}/roles`)
        .set(bearer(adminToken))
        .send({ profiles: ['CUSTOMER', 'COURIER', 'SUPER_ADMIN'] })
        .expect(200);
      expect(granted.body.user.profiles).toContain('SUPER_ADMIN');

      const customerAsAdmin = await api().get('/api/users').set(bearer(customerToken)).expect(200);
      expect(customerAsAdmin.body.total).toBeGreaterThanOrEqual(1);
    });

    test('suspensão encerra sessões, bloqueia login e pode ser revertida pelo administrador', async () => {
      const statusEmail = 'status@teste.local';
      const created = await register(statusEmail).expect(201);
      const statusUserId = created.body.user.id;
      const statusToken = (await login(statusEmail).expect(200)).body.accessToken;

      const suspended = await api()
        .patch(`/api/users/${statusUserId}/status`)
        .set(bearer(adminToken))
        .send({ status: 'suspended' })
        .expect(200);
      expect(suspended.body.user.status).toBe('suspended');

      await api().get('/api/auth/me').set(bearer(statusToken)).expect(401);
      await login(statusEmail).expect(403);

      await api()
        .patch(`/api/users/${statusUserId}/status`)
        .set(bearer(adminToken))
        .send({ status: 'active' })
        .expect(200);
      await login(statusEmail).expect(200);
    });

    test('rejeita perfis inválidos e IDs inválidos na administração', async () => {
      await api()
        .put(`/api/users/${customerId}/roles`)
        .set(bearer(adminToken))
        .send({ profiles: ['ROOT'] })
        .expect(400);

      await api()
        .put(`/api/users/${customerId}/roles`)
        .set(bearer(adminToken))
        .send({ profiles: [] })
        .expect(400);

      await api()
        .put('/api/users/nao-e-uuid/roles')
        .set(bearer(adminToken))
        .send({ profiles: ['CUSTOMER'] })
        .expect(400);
    });
  });
});
