import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';
import { hashPassword } from '../src/common/utils/password.util';

const PASSWORD = 'SenhaForte123';
const VALID_CPF_1 = '52998224725';
const VALID_CNPJ_1 = '11222333000181';
const VALID_CNPJ_2 = '11444777000161';

// PNG mínimo válido (magic bytes + IHDR) para testar upload de logo/capa
const VALID_PNG_BUFFER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
  0xde,
]);

function buildValidStorePayload(overrides: Record<string, unknown> = {}) {
  return {
    name: 'Açaí da Praça',
    legalName: 'Açaí da Praça Ltda',
    documentType: 'cnpj',
    documentNumber: VALID_CNPJ_1,
    responsibleName: 'Maria Lojista',
    email: 'loja1@novoacaija.test',
    phone: '(11) 99999-1111',
    whatsapp: '(11) 98888-1111',
    description: 'Açaí artesanal e vitaminas.',
    password: PASSWORD,
    acceptedTerms: true,
    acceptedPrivacyPolicy: true,
    address: {
      postalCode: '01310-100',
      street: 'Avenida Paulista',
      number: '1000',
      complement: 'Loja 2',
      neighborhood: 'Bela Vista',
      city: 'São Paulo',
      state: 'SP',
      country: 'BR',
    },
    openingHours: [
      { dayOfWeek: 1, isClosed: false, opensAt: '10:00', closesAt: '22:00' },
      { dayOfWeek: 0, isClosed: true },
    ],
    settings: {
      acceptsDelivery: true,
      acceptsPickup: true,
      defaultDeliveryFeeCents: 600,
      minimumOrderCents: 2000,
      estimatedPrepMinutes: 25,
    },
    ...overrides,
  };
}

describe('Cadastro, análise, aprovação e gestão de lojas (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let httpServer: any;
  let publicStorageDir: string;

  let adminToken: string;
  let customerToken: string;

  const api = () => request(httpServer);
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  async function createUserWithRoles(email: string, fullName: string, roleSlugs: string[]) {
    const user = await prisma.users.create({
      data: {
        email,
        password_hash: await hashPassword(PASSWORD),
        full_name: fullName,
        status: 'active',
        password_changed_at: new Date(),
      },
    });
    const roles = await prisma.roles.findMany({ where: { slug: { in: roleSlugs } } });
    await prisma.user_roles.createMany({
      data: roles.map((role) => ({
        user_id: user.id,
        role_id: role.id,
        granted_by_user_id: user.id,
      })),
    });
    const loginRes = await api()
      .post('/api/auth/login')
      .send({ email, password: PASSWORD })
      .expect(200);
    return { id: user.id, token: loginRes.body.accessToken as string };
  }

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) {
      throw new Error('Defina DATABASE_URL antes de executar os testes.');
    }

    publicStorageDir = path.join(os.tmpdir(), `novo-acai-ja-public-test-${process.pid}`);
    process.env.PUBLIC_STORAGE_DIR = publicStorageDir;
    fs.rmSync(publicStorageDir, { recursive: true, force: true });

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();

    prisma = app.get(PrismaService);
    httpServer = app.getHttpServer();

    await prisma.$executeRawUnsafe('TRUNCATE TABLE users CASCADE');

    const admin = await createUserWithRoles('admin.stores@novoacaija.test', 'Admin Plataforma', [
      'super_admin',
    ]);
    adminToken = admin.token;

    const customer = await createUserWithRoles(
      'cliente.stores@novoacaija.test',
      'Cliente Teste',
      ['customer'],
    );
    customerToken = customer.token;
  });

  afterAll(async () => {
    if (app) await app.close();
    if (publicStorageDir) {
      fs.rmSync(publicStorageDir, { recursive: true, force: true });
    }
  });

  test('1, 5, 11, 12, 13, 14: cadastro válido sem GPS fica pendente, não inicia trial, bloqueia pedidos, impede autoaprovação, aprova no admin, inicia trial de 30 dias e preserva histórico', async () => {
    const res = await api()
      .post('/api/stores/register')
      .send(buildValidStorePayload())
      .expect(201);

    const storeId = res.body.id as string;
    expect(res.body.status).toBe('pending');
    expect(res.body.isEnabled).toBe(false);
    expect(res.body.address.latitude).toBeNull();
    expect(res.body.subscription).toBeNull();

    // Notificação de cadastro recebido registrada.
    const receivedNotif = await prisma.notifications.findFirst({
      where: { store_id: storeId, type: 'store.registration_received' },
    });
    expect(receivedNotif).toBeTruthy();

    // Login com a conta criada para o proprietário.
    const ownerLogin = await api()
      .post('/api/auth/login')
      .send({ email: 'loja1@novoacaija.test', password: PASSWORD })
      .expect(200);
    const ownerToken = ownerLogin.body.accessToken as string;

    // 5 e 12: loja pendente não aparece na listagem pública e não pode receber pedidos.
    const publicListPending = await api().get('/api/stores/public').expect(200);
    expect(publicListPending.body.items.map((s: any) => s.id)).not.toContain(storeId);

    await api()
      .post(`/api/orders/stores/${storeId}/eligibility`)
      .set(auth(customerToken))
      .expect(403);

    // 14: nenhuma assinatura/trial criada antes da aprovação.
    const subsBeforeApproval = await prisma.subscriptions.count({ where: { store_id: storeId } });
    expect(subsBeforeApproval).toBe(0);

    // 11: proprietário não pode aprovar a própria loja.
    await api()
      .post(`/api/admin/stores/${storeId}/approve`)
      .set(auth(ownerToken))
      .send({})
      .expect(403);

    // Upload de logo e capa válidos + rejeição de arquivo inválido.
    await api()
      .post(`/api/stores/${storeId}/logo`)
      .set(auth(ownerToken))
      .attach('file', Buffer.from('not-an-image'), 'fake.png')
      .expect(400);

    const logoRes = await api()
      .post(`/api/stores/${storeId}/logo`)
      .set(auth(ownerToken))
      .attach('file', VALID_PNG_BUFFER, 'logo.png')
      .expect(200);
    expect(logoRes.body.publicUrl).toMatch(/^\/api\/stores\/media\/store-logos\//);

    const coverRes = await api()
      .post(`/api/stores/${storeId}/cover`)
      .set(auth(ownerToken))
      .attach('file', VALID_PNG_BUFFER, 'capa.png')
      .expect(200);
    expect(coverRes.body.publicUrl).toMatch(/^\/api\/stores\/media\/store-covers\//);

    // Admin coloca em análise (UNDER_REVIEW) -> ainda não inicia trial e ainda bloqueia pedidos.
    const reviewRes = await api()
      .post(`/api/admin/stores/${storeId}/review`)
      .set(auth(adminToken))
      .send({ reason: 'Iniciando conferência documental.' })
      .expect(200);
    expect(reviewRes.body.status).toBe('under_review');
    expect(reviewRes.body.subscription).toBeNull();

    await api()
      .post(`/api/orders/stores/${storeId}/eligibility`)
      .set(auth(customerToken))
      .expect(403);

    // 6 e 14: Admin aprova -> status approved, isEnabled true, trial de 30 dias criado.
    const approveRes = await api()
      .post(`/api/admin/stores/${storeId}/approve`)
      .set(auth(adminToken))
      .send({ reason: 'Documentação conferida e aprovada.' })
      .expect(200);

    expect(approveRes.body.status).toBe('approved');
    expect(approveRes.body.isEnabled).toBe(true);
    expect(approveRes.body.subscription).toBeTruthy();
    expect(approveRes.body.subscription.status).toBe('trialing');

    const startedAt = new Date(approveRes.body.subscription.startedAt).getTime();
    const trialEndsAt = new Date(approveRes.body.subscription.trialEndsAt).getTime();
    const diffDays = Math.round((trialEndsAt - startedAt) / (1000 * 60 * 60 * 24));
    expect(diffDays).toBe(30);

    // Loja aprovada aparece no catálogo público e passa a poder receber pedidos.
    const publicListApproved = await api().get('/api/stores/public').expect(200);
    expect(publicListApproved.body.items.map((s: any) => s.id)).toContain(storeId);

    const eligRes = await api()
      .post(`/api/orders/stores/${storeId}/eligibility`)
      .set(auth(customerToken))
      .expect(200);
    expect(eligRes.body.eligible).toBe(true);

    // 13: histórico preservado com todas as transições.
    const historyRes = await api()
      .get(`/api/stores/${storeId}/approval-history`)
      .set(auth(ownerToken))
      .expect(200);
    expect(historyRes.body.items.length).toBeGreaterThanOrEqual(3);
    const actions = historyRes.body.items.map((h: any) => h.action);
    expect(actions).toEqual(expect.arrayContaining(['submitted', 'start_review', 'approve']));
  });

  test('2, 3, 4: rejeita cadastro incompleto, dados inválidos e e-mail já cadastrado', async () => {
    // 2: cadastro incompleto (sem endereço e termos recusados)
    await api()
      .post('/api/stores/register')
      .send({
        name: 'Açaí Incompleto',
        documentType: 'cpf',
        documentNumber: VALID_CPF_1,
        responsibleName: 'João',
        email: 'incompleto@novoacaija.test',
        phone: '(11) 99999-2222',
        password: PASSWORD,
        acceptedTerms: false,
        acceptedPrivacyPolicy: true,
      })
      .expect(400);

    // 3: CPF inválido e horário de fechamento anterior à abertura
    await api()
      .post('/api/stores/register')
      .send(
        buildValidStorePayload({
          email: 'invalido@novoacaija.test',
          documentType: 'cpf',
          documentNumber: '11111111111',
        }),
      )
      .expect(400);

    await api()
      .post('/api/stores/register')
      .send(
        buildValidStorePayload({
          email: 'horario@novoacaija.test',
          documentType: 'cpf',
          documentNumber: VALID_CPF_1,
          openingHours: [{ dayOfWeek: 1, isClosed: false, opensAt: '22:00', closesAt: '10:00' }],
        }),
      )
      .expect(400);

    // 4: e-mail já cadastrado
    await api()
      .post('/api/stores/register')
      .send(
        buildValidStorePayload({
          email: 'loja1@novoacaija.test',
          documentType: 'cpf',
          documentNumber: VALID_CPF_1,
        }),
      )
      .expect(409);
  });

  test('7, 8, 9, 10, 12, 13: solicitação de correção, rejeição com motivo, suspensão, reativação e bloqueio de pedidos', async () => {
    const reg = await api()
      .post('/api/stores/register')
      .send(
        buildValidStorePayload({
          name: 'Açaí Tropical',
          legalName: 'Açaí Tropical ME',
          documentType: 'cnpj',
          documentNumber: VALID_CNPJ_2,
          email: 'loja2@novoacaija.test',
          address: {
            postalCode: '01310-200',
            street: 'Rua Augusta',
            number: '500',
            neighborhood: 'Consolação',
            city: 'São Paulo',
            state: 'SP',
            latitude: -23.5535,
            longitude: -46.6552,
          },
        }),
      )
      .expect(201);

    const store2Id = reg.body.id as string;
    const owner2Login = await api()
      .post('/api/auth/login')
      .send({ email: 'loja2@novoacaija.test', password: PASSWORD })
      .expect(200);
    const owner2Token = owner2Login.body.accessToken as string;

    // 8: Solicitação de correções -> under_review com correctionNotes visíveis ao proprietário
    const corrRes = await api()
      .post(`/api/admin/stores/${store2Id}/request-corrections`)
      .set(auth(adminToken))
      .send({
        reason: 'Dados de contato incompletos.',
        correctionNotes: 'Informar WhatsApp comercial atualizado.',
      })
      .expect(200);
    expect(corrRes.body.status).toBe('under_review');
    expect(corrRes.body.correctionNotes).toBe('Informar WhatsApp comercial atualizado.');

    // Proprietário atualiza descrição/whatsapp e reenvia
    await api()
      .patch(`/api/stores/${store2Id}`)
      .set(auth(owner2Token))
      .send({ whatsapp: '(11) 97777-3333', description: 'Atualizado conforme solicitação.' })
      .expect(200);

    const resubRes = await api()
      .post(`/api/stores/${store2Id}/resubmit`)
      .set(auth(owner2Token))
      .send({ notes: 'WhatsApp atualizado.' })
      .expect(200);
    expect(resubRes.body.status).toBe('pending');

    // 7: Rejeição com motivo -> rejected, bloqueada para pedidos, sem trial
    const rejRes = await api()
      .post(`/api/admin/stores/${store2Id}/reject`)
      .set(auth(adminToken))
      .send({
        reason: 'Alvará municipal divergente.',
        correctionNotes: 'Corrigir razão social antes de reenviar.',
      })
      .expect(200);
    expect(rejRes.body.status).toBe('rejected');
    expect(rejRes.body.rejectionReason).toBe('Alvará municipal divergente.');
    expect(rejRes.body.subscription).toBeNull();

    await api()
      .post(`/api/orders/stores/${store2Id}/eligibility`)
      .set(auth(customerToken))
      .expect(403);

    // Reenvia e aprova para testar suspensão e reativação
    await api()
      .post(`/api/stores/${store2Id}/resubmit`)
      .set(auth(owner2Token))
      .send({})
      .expect(200);

    await api()
      .post(`/api/admin/stores/${store2Id}/approve`)
      .set(auth(adminToken))
      .send({ reason: 'Aprovada após correção.' })
      .expect(200);

    // 9 e 12: Suspensão bloqueia novos pedidos
    const suspRes = await api()
      .post(`/api/admin/stores/${store2Id}/suspend`)
      .set(auth(adminToken))
      .send({ reason: 'Pendência operacional temporária.' })
      .expect(200);
    expect(suspRes.body.status).toBe('suspended');
    expect(suspRes.body.isEnabled).toBe(false);

    await api()
      .post(`/api/orders/stores/${store2Id}/eligibility`)
      .set(auth(customerToken))
      .expect(403);

    // 10: Reativação volta para approved e libera novos pedidos
    const reactRes = await api()
      .post(`/api/admin/stores/${store2Id}/reactivate`)
      .set(auth(adminToken))
      .send({ reason: 'Pendência resolvida.' })
      .expect(200);
    expect(reactRes.body.status).toBe('approved');
    expect(reactRes.body.isEnabled).toBe(true);

    await api()
      .post(`/api/orders/stores/${store2Id}/eligibility`)
      .set(auth(customerToken))
      .expect(200);

    // Admin listagem e filtro por estado
    const adminList = await api()
      .get('/api/admin/stores?status=approved&q=Tropical')
      .set(auth(adminToken))
      .expect(200);
    expect(adminList.body.items.some((s: any) => s.id === store2Id)).toBe(true);

    // 13: Histórico completo preservado
    const history = await api()
      .get(`/api/admin/stores/${store2Id}/approval-history`)
      .set(auth(adminToken))
      .expect(200);
    const actions = history.body.items.map((h: any) => h.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        'submitted',
        'request_corrections',
        'resubmitted',
        'reject',
        'approve',
        'suspend',
        'reactivate',
      ]),
    );
  });
});
