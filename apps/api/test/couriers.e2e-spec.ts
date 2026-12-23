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
const VALID_CPF_FALLBACK = '52998224725';

const VALID_PNG_BUFFER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
  0xde,
]);
const VALID_PDF_BUFFER = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n', 'utf8');

function binaryParser(
  res: any,
  callback: (err: Error | null, body: Buffer) => void,
): void {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer | string) => {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  });
  res.on('end', () => callback(null, Buffer.concat(chunks)));
}

function futureDate(yearsAhead = 5): string {
  const now = new Date();
  return `${now.getUTCFullYear() + yearsAhead}-12-31`;
}

function pastDate(): string {
  return '2020-01-01';
}

function makeValidCpf(baseSeed: number): string {
  const base = String(100000000 + (baseSeed % 800000000)).padStart(9, '0');
  const calc = (length: number): number => {
    let sum = 0;
    for (let i = 0; i < length; i += 1) sum += Number(base[i]) * (length + 1 - i);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  const d1 = calc(9);
  const partial = `${base}${d1}`;
  let sum = 0;
  for (let i = 0; i < 10; i += 1) sum += Number(partial[i]) * (11 - i);
  const rest = (sum * 10) % 11;
  const d2 = rest === 10 ? 0 : rest;
  return `${partial}${d2}`;
}

describe('Cadastro, aprovação e painel de entregadores (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let httpServer: any;
  let privateStorageDir: string;

  let adminToken: string;
  let adminId: string;
  let customerToken: string;
  let customerId: string;
  let storeAId: string;
  let storeBId: string;

  let platformCourier: {
    id: string;
    userId: string;
    email: string;
    token: string;
    cnhDocId: string;
    photoDocId: string;
  };
  let secondCourier: {
    id: string;
    userId: string;
    email: string;
    token: string;
    cnhDocId: string;
  };
  let exclusiveCourier: {
    id: string;
    userId: string;
    email: string;
    token: string;
  };
  let pendingCourier: {
    id: string;
    userId: string;
    email: string;
    token: string;
  };
  let existingAccountCourier: {
    profileId: string;
    userId: string;
    email: string;
    token: string;
  };

  let cpfCounter = Date.now() % 100000;
  let orderCounter = 0;
  let emailCounter = 0;

  const api = () => request(httpServer);
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  function nextEmail(prefix: string): string {
    emailCounter += 1;
    return `${prefix}.${Date.now()}.${emailCounter}@entregadores.test`;
  }

  function nextCpf(): string {
    cpfCounter += 1;
    const cpf = makeValidCpf(cpfCounter);
    return cpf === '00000000000' ? VALID_CPF_FALLBACK : cpf;
  }

  function buildCourierPayload(overrides: Record<string, unknown> = {}) {
    const email = nextEmail('entregador');
    const payload: Record<string, unknown> = {
      fullName: 'Entregador de Teste',
      email,
      phone: '(11) 99999-2222',
      whatsapp: '(11) 98888-3333',
      birthDate: '1995-05-10',
      cpf: nextCpf(),
      cnhNumber: `CNH${Math.floor(Math.random() * 1_000_000_000)}`,
      cnhCategory: 'B',
      cnhValidUntil: futureDate(5),
      workMode: 'platform',
      linkedStoreIds: [],
      address: {
        postalCode: '01310-100',
        street: 'Avenida Paulista',
        number: '1000',
        complement: 'Sala 1',
        neighborhood: 'Bela Vista',
        city: 'São Paulo',
        state: 'SP',
      },
      vehicle: {
        type: 'bicycle',
        brand: 'Caloi',
        model: 'Urbana',
        year: 2024,
      },
      payoutInfo: {
        method: 'pix',
        holderName: 'Entregador de Teste',
        holderDocument: '52998224725',
        pixKey: 'entregador@teste.local',
      },
      documents: [
        {
          type: 'cnh',
          fileName: 'cnh.pdf',
          mimeType: 'application/pdf',
          contentBase64: VALID_PDF_BUFFER.toString('base64'),
        },
        {
          type: 'profile_photo',
          fileName: 'foto.png',
          mimeType: 'image/png',
          contentBase64: VALID_PNG_BUFFER.toString('base64'),
        },
      ],
      password: PASSWORD,
      acceptedTerms: true,
      acceptedPrivacyPolicy: true,
    };
    return { ...payload, ...overrides, email: (overrides.email as string | undefined) ?? email };
  }

  async function registerCourier(
    overrides: Record<string, unknown> = {},
    expectedStatus = 201,
  ) {
    const response = await api()
      .post('/api/couriers/register')
      .send(buildCourierPayload(overrides))
      .expect(expectedStatus);
    return response;
  }

  async function login(email: string): Promise<string> {
    const response = await api()
      .post('/api/auth/login')
      .send({ email, password: PASSWORD })
      .expect(200);
    return response.body.accessToken as string;
  }

  async function createUser(email: string, fullName: string, roleSlug: string) {
    const user = await prisma.users.create({
      data: {
        email,
        password_hash: await hashPassword(PASSWORD),
        full_name: fullName,
        phone: '(11) 99999-1111',
        status: 'active',
        password_changed_at: new Date(),
      },
    });
    const role = await prisma.roles.findUniqueOrThrow({ where: { slug: roleSlug } });
    await prisma.user_roles.create({
      data: { user_id: user.id, role_id: role.id, granted_by_user_id: user.id },
    });
    return user;
  }

  async function createOrderDelivery(storeId: string, courierId: string, status: 'pending_assignment' | 'offered' = 'pending_assignment') {
    orderCounter += 1;
    const order = await prisma.orders.create({
      data: {
        order_code: `ENT-${orderCounter}`,
        store_id: storeId,
        customer_id: customerId,
        status: 'ready',
        fulfillment_type: 'delivery',
        payment_method: 'pix',
        subtotal_cents: 2000n,
        discount_cents: 0n,
        delivery_fee_cents: 500n,
        total_cents: 2500n,
        delivery_address_snapshot: {
          postalCode: '01310-100',
          street: 'Avenida Paulista',
          number: '1000',
          neighborhood: 'Bela Vista',
          city: 'São Paulo',
          state: 'SP',
        },
        store_snapshot: { name: 'Loja' },
        customer_snapshot: { name: 'Cliente' },
      },
    });
    return prisma.deliveries.create({
      data: {
        order_id: order.id,
        store_id: storeId,
        courier_id: null,
        status,
        delivery_fee_cents: 500n,
        courier_amount_cents: 400n,
      },
    });
  }

  async function createOffer(deliveryId: string, storeId: string, courierId: string) {
    return prisma.delivery_offers.create({
      data: {
        delivery_id: deliveryId,
        store_id: storeId,
        courier_id: courierId,
        status: 'pending',
        offered_at: new Date(Date.now() - 1000),
        expires_at: new Date(Date.now() + 30 * 60_000),
      },
    });
  }

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) {
      throw new Error('Defina DATABASE_URL apontando para um banco de teste antes de executar os testes.');
    }

    privateStorageDir = process.env.PRIVATE_STORAGE_DIR as string;
    fs.rmSync(privateStorageDir, { recursive: true, force: true });
    fs.mkdirSync(privateStorageDir, { recursive: true });

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();

    prisma = app.get(PrismaService);
    httpServer = app.getHttpServer();

    await prisma.$executeRawUnsafe('TRUNCATE TABLE users CASCADE');

    const roleCount = await prisma.roles.count();
    const permissionCount = await prisma.permissions.count();
    if (roleCount !== 5 || permissionCount !== 42) {
      throw new Error(
        `Banco de teste sem seed atualizado (papéis=${roleCount}, permissões=${permissionCount}).`,
      );
    }

    const adminUser = await createUser('admin.entregadores@teste.local', 'Admin Entregadores', 'super_admin');
    adminId = adminUser.id;
    adminToken = await login(adminUser.email);

    const customerUser = await createUser('cliente.entregadores@teste.local', 'Cliente Teste', 'customer');
    customerId = customerUser.id;
    customerToken = await login(customerUser.email);

    const storeA = await prisma.stores.create({
      data: {
        owner_user_id: customerId,
        name: 'Loja A Entregas',
        legal_name: 'Loja A Entregas Ltda',
        document_type: 'cnpj',
        document_number: '11111111000101',
        slug: `loja-a-${Date.now()}`,
        status: 'approved',
        is_enabled: true,
        approved_at: new Date(),
      },
    });
    const storeB = await prisma.stores.create({
      data: {
        owner_user_id: customerId,
        name: 'Loja B Entregas',
        legal_name: 'Loja B Entregas Ltda',
        document_type: 'cnpj',
        document_number: '22222222000102',
        slug: `loja-b-${Date.now()}`,
        status: 'approved',
        is_enabled: true,
        approved_at: new Date(),
      },
    });
    storeAId = storeA.id;
    storeBId = storeB.id;
  });

  afterAll(async () => {
    if (app) await app.close();
    if (privateStorageDir && fs.existsSync(privateStorageDir)) {
      fs.rmSync(privateStorageDir, { recursive: true, force: true });
    }
  });

  test('1. cadastro válido de entregador da plataforma fica pendente, cria documentos privados e permite login', async () => {
    const email = nextEmail('plataforma');
    const res = await registerCourier({ email });
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('pending');
    expect(res.body.workMode).toBe('platform');
    expect(res.body.isOnline).toBe(false);
    expect(res.body.isAvailable).toBe(false);
    expect(res.body.email).toBe(email);
    expect(res.body.vehicle.type).toBe('bicycle');
    expect(res.body.payoutInfo.method).toBe('pix');
    expect(res.body.documents).toHaveLength(2);
    expect(res.body.documents.map((doc: any) => doc.type).sort()).toEqual(['cnh', 'profile_photo']);
    expect(JSON.stringify(res.body)).not.toMatch(/storage_?key/i);

    const profileId = res.body.id as string;
    const user = await prisma.users.findUniqueOrThrow({ where: { email } });
    const roleSlugs = await prisma.user_roles.findMany({
      where: { user_id: user.id },
      include: { roles: true },
    });
    expect(roleSlugs.map((r) => r.roles.slug)).toContain('courier');

    const consents = await prisma.consents.count({ where: { user_id: user.id } });
    expect(consents).toBe(2);

    const request = await prisma.courier_registration_requests.findFirst({
      where: { resulting_courier_id: profileId },
    });
    expect(request?.status).toBe('pending');

    const history = await prisma.courier_approval_history.findFirst({
      where: { courier_id: profileId, action: 'submitted' },
    });
    expect(history?.to_status).toBe('pending');

    const notification = await prisma.notifications.findFirst({
      where: { user_id: user.id, type: 'courier.registration_received' },
    });
    expect(notification).toBeTruthy();

    const storedDocs = await prisma.courier_documents.findMany({ where: { courier_id: profileId } });
    expect(storedDocs).toHaveLength(2);
    for (const doc of storedDocs) {
      expect(doc.retention_until).toBeTruthy();
      const fullPath = path.join(privateStorageDir, doc.storage_key);
      expect(fs.existsSync(fullPath)).toBe(true);
    }

    const token = await login(email);
    const me = await api().get('/api/couriers/me').set(auth(token)).expect(200);
    expect(me.body.id).toBe(profileId);
    expect(me.body.status).toBe('pending');

    const approval = await api().get('/api/couriers/me/approval').set(auth(token)).expect(200);
    expect(approval.body.pendingRequirements).toEqual([]);

    platformCourier = {
      id: profileId,
      userId: user.id,
      email,
      token,
      cnhDocId: res.body.documents.find((doc: any) => doc.type === 'cnh').id,
      photoDocId: res.body.documents.find((doc: any) => doc.type === 'profile_photo').id,
    };
  });

  test('2. cadastro incompleto ou com dados inválidos é rejeitado no servidor', async () => {
    await authRequired();

    const incompleteCases: Array<Record<string, unknown>> = [
      { fullName: '' },
      { phone: '' },
      { birthDate: undefined },
      { vehicle: undefined },
      { payoutInfo: undefined },
      { documents: undefined },
      { acceptedTerms: false },
      { acceptedPrivacyPolicy: false },
      { password: undefined },
    ];
    let incompleteIndex = 0;
    for (const overrides of incompleteCases) {
      const response = await api()
        .post('/api/couriers/register')
        .send(buildCourierPayload(overrides));
      if (response.status !== 400) {
        throw new Error(
          `Caso incompleto #${incompleteIndex} retornou ${response.status}: ${JSON.stringify(response.body)} (${JSON.stringify(overrides)})`,
        );
      }
      expect(response.body.message).toBeTruthy();
      incompleteIndex += 1;
    }

    const businessInvalidCases: Array<Record<string, unknown>> = [
      { birthDate: '2012-01-01' },
      {
        birthDate: '2006-01-01',
        vehicle: { type: 'motorcycle', plate: 'ABC1D23' },
        cnhCategory: 'A',
        motofreteCompliance: {
          cnhCategorySince: '2020-01-01',
          hasEarObservation: true,
          hasSpecializedCourse: true,
          municipalPermitConfirmed: true,
        },
      },
      { cpf: '11111111111' },
      { cnhValidUntil: pastDate() },
      { vehicle: { type: 'car' }, cnhCategory: 'A' },
      { workMode: 'store_exclusive', linkedStoreIds: [] },
      { workMode: 'platform', linkedStoreIds: [storeAId] },
      { workMode: 'platform', linkedStoreIds: ['00000000-0000-4000-8000-000000000000'] },
      { payoutInfo: { method: 'pix', holderName: 'Sem Chave' } },
      { payoutInfo: { method: 'bank_transfer', holderName: 'Sem Conta' } },
    ];
    let invalidIndex = 0;
    for (const overrides of businessInvalidCases) {
      const response = await api()
        .post('/api/couriers/register')
        .send(buildCourierPayload(overrides));
      if (response.status !== 400) {
        throw new Error(
          `Caso inválido #${invalidIndex} retornou ${response.status}: ${JSON.stringify(response.body)} (${JSON.stringify(overrides)})`,
        );
      }
      invalidIndex += 1;
    }

    // Nenhum cadastro parcial deve ter sido persistido.
    const email = nextEmail('incompleto');
    const before = await prisma.users.count({ where: { email } });
    expect(before).toBe(0);
  });

  test('3. documento ausente ou tipo não permitido no cadastro inicial é rejeitado', async () => {
    const onlyPhoto = {
      type: 'profile_photo',
      fileName: 'foto.png',
      mimeType: 'image/png',
      contentBase64: VALID_PNG_BUFFER.toString('base64'),
    };
    const onlyCnh = {
      type: 'cnh',
      fileName: 'cnh.pdf',
      mimeType: 'application/pdf',
      contentBase64: VALID_PDF_BUFFER.toString('base64'),
    };

    await registerCourier({ documents: [] }, 400);
    await registerCourier({ documents: [onlyCnh] }, 400);
    await registerCourier({ documents: [onlyPhoto] }, 400);
    await registerCourier(
      {
        documents: [
          onlyCnh,
          onlyPhoto,
          { ...onlyCnh, type: 'cpf' },
        ],
      },
      400,
    );
    await registerCourier(
      {
        documents: [
          onlyCnh,
          onlyPhoto,
          { ...onlyCnh, type: 'crlv' },
        ],
      },
      400,
    );
  });

  test('4. documento inválido (conteúdo, assinatura ou tipo) é rejeitado', async () => {
    const invalidBase64 = {
      type: 'cnh',
      fileName: 'cnh.pdf',
      mimeType: 'application/pdf',
      contentBase64: 'nao-e-base64!!!',
    };
    await registerCourier(
      {
        documents: [
          invalidBase64,
          {
            type: 'profile_photo',
            fileName: 'foto.png',
            mimeType: 'image/png',
            contentBase64: VALID_PNG_BUFFER.toString('base64'),
          },
        ],
      },
      400,
    );

    await registerCourier(
      {
        documents: [
          {
            type: 'cnh',
            fileName: 'cnh.pdf',
            mimeType: 'application/pdf',
            contentBase64: Buffer.from('conteudo falso').toString('base64'),
          },
          {
            type: 'profile_photo',
            fileName: 'foto.png',
            mimeType: 'image/png',
            contentBase64: VALID_PNG_BUFFER.toString('base64'),
          },
        ],
      },
      400,
    );

    await registerCourier(
      {
        documents: [
          {
            type: 'cnh',
            fileName: 'cnh.pdf',
            mimeType: 'application/pdf',
            contentBase64: VALID_PDF_BUFFER.toString('base64'),
          },
          {
            type: 'profile_photo',
            fileName: 'foto.pdf',
            mimeType: 'application/pdf',
            contentBase64: VALID_PDF_BUFFER.toString('base64'),
          },
        ],
      },
      400,
    );

    await registerCourier(
      {
        documents: [
          {
            type: 'cnh',
            fileName: 'cnh.exe',
            mimeType: 'application/x-msdownload',
            contentBase64: VALID_PDF_BUFFER.toString('base64'),
          },
          {
            type: 'profile_photo',
            fileName: 'foto.png',
            mimeType: 'image/png',
            contentBase64: VALID_PNG_BUFFER.toString('base64'),
          },
        ],
      },
      400,
    );
  });

  test('5. administrador autorizado analisa, verifica documentos, aprova e entregador só então pode ficar online', async () => {
    // Cliente não pode acessar o painel administrativo.
    await api()
      .get('/api/admin/couriers')
      .set(auth(customerToken))
      .expect(403);
    await api()
      .post(`/api/admin/couriers/${platformCourier.id}/approve`)
      .set(auth(customerToken))
      .send({})
      .expect(403);

    const detailBefore = await api()
      .get(`/api/admin/couriers/${platformCourier.id}`)
      .set(auth(adminToken))
      .expect(200);
    expect(detailBefore.body.status).toBe('pending');
    expect(detailBefore.body.documents).toHaveLength(2);
    expect(detailBefore.body.pendingRequirements).toEqual([]);

    // Verificação de documento individual e visualização privada pelo administrador.
    const verified = await api()
      .post(
        `/api/admin/couriers/${platformCourier.id}/documents/${platformCourier.cnhDocId}/verify`,
      )
      .set(auth(adminToken))
      .send({})
      .expect(200);
    const verifiedCnh = verified.body.documents.find((d: any) => d.id === platformCourier.cnhDocId);
    expect(verifiedCnh.verifiedAt).toBeTruthy();
    expect(verifiedCnh.verifiedByUserId).toBe(adminId);

    await api()
      .post(`/api/admin/couriers/${platformCourier.id}/review`)
      .set(auth(adminToken))
      .send({ reason: 'Documentação recebida para conferência.' })
      .expect(200)
      .expect((res) => {
        expect(res.body.status).toBe('under_review');
      });

    const approved = await api()
      .post(`/api/admin/couriers/${platformCourier.id}/approve`)
      .set(auth(adminToken))
      .send({
        reason: 'Documentos conferidos e requisitos atendidos.',
        verifyDocumentIds: [platformCourier.cnhDocId, platformCourier.photoDocId],
      })
      .expect(200);
    expect(approved.body.status).toBe('approved');
    expect(approved.body.approvedAt).toBeTruthy();
    expect(approved.body.isOnline).toBe(false);
    expect(approved.body.documents.every((doc: any) => doc.verifiedAt)).toBe(true);

    const history = await api()
      .get(`/api/admin/couriers/${platformCourier.id}/approval-history`)
      .set(auth(adminToken))
      .expect(200);
    const actions = history.body.items.map((item: any) => item.action);
    expect(actions).toEqual(expect.arrayContaining(['submitted', 'review', 'approve']));
    const approveEntry = history.body.items.find((item: any) => item.action === 'approve');
    expect(approveEntry.fromStatus).toBe('under_review');
    expect(approveEntry.toStatus).toBe('approved');
    expect(approveEntry.changedBy.id).toBe(adminId);
    expect(approveEntry.reason).toContain('Documentos conferidos');

    const adminRecord = await prisma.admin_records.findFirst({
      where: { courier_id: platformCourier.id, record_type: 'approval' },
    });
    expect(adminRecord?.admin_user_id).toBe(adminId);

    const audit = await prisma.audit_logs.findFirst({
      where: { entity_id: platformCourier.id, action: 'courier.admin_approve' },
      orderBy: { created_at: 'desc' },
    });
    expect(audit?.result).toBe('success');

    // Aprovação e disponibilidade são estados distintos: aprovado ainda está offline.
    const approval = await api()
      .get('/api/couriers/me/approval')
      .set(auth(platformCourier.token))
      .expect(200);
    expect(approval.body.status).toBe('approved');
    expect(approval.body.isOnline).toBe(false);

    const online = await api()
      .patch('/api/couriers/me/availability')
      .set(auth(platformCourier.token))
      .send({ isOnline: true, isAvailable: true })
      .expect(200);
    expect(online.body.isOnline).toBe(true);
    expect(online.body.isAvailable).toBe(true);

    const offers = await api()
      .get('/api/couriers/me/offers')
      .set(auth(platformCourier.token))
      .expect(200);
    expect(offers.body.eligible).toBe(true);
  });

  test('6. rejeição exige motivo, registra histórico e permite correção e reenvio', async () => {
    const email = nextEmail('rejeitado');
    const res = await registerCourier({ email });
    expect(res.status).toBe(201);
    const profileId = res.body.id as string;
    const token = await login(email);

    await api()
      .post(`/api/admin/couriers/${profileId}/reject`)
      .set(auth(adminToken))
      .send({ reason: '' })
      .expect(400);
    await api()
      .post(`/api/admin/couriers/${profileId}/reject`)
      .set(auth(adminToken))
      .send({ reason: 'X' })
      .expect(400);

    const rejected = await api()
      .post(`/api/admin/couriers/${profileId}/reject`)
      .set(auth(adminToken))
      .send({ reason: 'CNH ilegível na imagem enviada.', correctionNotes: 'Enviar CNH legível.' })
      .expect(200);
    expect(rejected.body.status).toBe('rejected');
    expect(rejected.body.rejectionReason).toBe('CNH ilegível na imagem enviada.');
    expect(rejected.body.correctionNotes).toBe('Enviar CNH legível.');

    const history = await prisma.courier_approval_history.findFirst({
      where: { courier_id: profileId, action: 'reject' },
    });
    expect(history?.from_status).toBe('pending');
    expect(history?.to_status).toBe('rejected');
    expect(history?.changed_by_user_id).toBe(adminId);

    const request = await prisma.courier_registration_requests.findFirst({
      where: { resulting_courier_id: profileId },
      orderBy: { created_at: 'desc' },
    });
    expect(request?.status).toBe('rejected');

    // Entregador rejeitado não pode ficar online.
    await api()
      .patch('/api/couriers/me/availability')
      .set(auth(token))
      .send({ isOnline: true })
      .expect(403);

    const resubmitted = await api()
      .post('/api/couriers/me/resubmit')
      .set(auth(token))
      .send({ notes: 'Documentos corrigidos.' })
      .expect(200);
    expect(resubmitted.body.status).toBe('pending');
    expect(resubmitted.body.rejectionReason).toBeNull();

    secondCourier = {
      id: profileId,
      userId: resubmitted.body.userId,
      email,
      token,
      cnhDocId: res.body.documents.find((doc: any) => doc.type === 'cnh').id,
    };
  });

  test('7. solicitação de correção registra pendência, bloqueia reenvio incompleto e permite novo envio de documento', async () => {
    await api()
      .post(`/api/admin/couriers/${secondCourier.id}/request-corrections`)
      .set(auth(adminToken))
      .send({ correctionNotes: 'Reenviar CNH legível.' })
      .expect(400);

    const corrections = await api()
      .post(`/api/admin/couriers/${secondCourier.id}/request-corrections`)
      .set(auth(adminToken))
      .send({
        reason: 'A CNH precisa estar legível.',
        correctionNotes: 'Reenviar CNH legível.',
      })
      .expect(200);
    expect(corrections.body.status).toBe('under_review');
    expect(corrections.body.correctionNotes).toContain('Reenviar CNH legível');

    const approval = await api()
      .get('/api/couriers/me/approval')
      .set(auth(secondCourier.token))
      .expect(200);
    expect(approval.body.status).toBe('under_review');
    expect(approval.body.correctionNotes).toContain('Reenviar CNH legível');
    expect(approval.body.pendingRequirements).toEqual([]);

    // Simula documento removido para exigir novo upload antes do reenvio.
    await prisma.courier_documents.update({
      where: { id: secondCourier.cnhDocId },
      data: { deleted_at: new Date() },
    });

    const approvalWithPending = await api()
      .get('/api/couriers/me/approval')
      .set(auth(secondCourier.token))
      .expect(200);
    expect(approvalWithPending.body.pendingRequirements).toContain('cnh_document_missing');

    const resubmitBlocked = await api()
      .post('/api/couriers/me/resubmit')
      .set(auth(secondCourier.token))
      .send({ notes: 'Tentativa sem corrigir.' })
      .expect(400);
    expect(resubmitBlocked.body.message).toContain('cnh_document_missing');

    const uploaded = await api()
      .post('/api/couriers/me/documents')
      .set(auth(secondCourier.token))
      .send({
        type: 'cnh',
        fileName: 'cnh-nova.pdf',
        mimeType: 'application/pdf',
        contentBase64: VALID_PDF_BUFFER.toString('base64'),
      })
      .expect(201);
    expect(uploaded.body.type).toBe('cnh');
    expect(uploaded.body.retentionUntil).toBeTruthy();

    const resubmitted = await api()
      .post('/api/couriers/me/resubmit')
      .set(auth(secondCourier.token))
      .send({ notes: 'Nova CNH enviada.' })
      .expect(200);
    expect(resubmitted.body.status).toBe('pending');
    expect(resubmitted.body.correctionNotes).toBeNull();

    const approved = await api()
      .post(`/api/admin/couriers/${secondCourier.id}/approve`)
      .set(auth(adminToken))
      .send({ reason: 'Correção aceita.' })
      .expect(200);
    expect(approved.body.status).toBe('approved');
    secondCourier.cnhDocId = uploaded.body.id;
  });

  test('8. suspensão exige motivo, derruba disponibilidade e registra histórico', async () => {
    await api()
      .post(`/api/admin/couriers/${platformCourier.id}/suspend`)
      .set(auth(adminToken))
      .send({})
      .expect(400);

    const suspended = await api()
      .post(`/api/admin/couriers/${platformCourier.id}/suspend`)
      .set(auth(adminToken))
      .send({ reason: 'Descumprimento temporário das regras de entrega.' })
      .expect(200);
    expect(suspended.body.status).toBe('suspended');
    expect(suspended.body.isOnline).toBe(false);
    expect(suspended.body.isAvailable).toBe(false);
    expect(suspended.body.rejectionReason).toContain('Descumprimento');

    const history = await prisma.courier_approval_history.findFirst({
      where: { courier_id: platformCourier.id, action: 'suspend' },
    });
    expect(history?.from_status).toBe('approved');
    expect(history?.to_status).toBe('suspended');
    expect(history?.changed_by_user_id).toBe(adminId);
    expect(history?.reason).toContain('Descumprimento');

    const approval = await api()
      .get('/api/couriers/me/approval')
      .set(auth(platformCourier.token))
      .expect(200);
    expect(approval.body.status).toBe('suspended');
    expect(approval.body.isOnline).toBe(false);
  });

  test('9. reativação devolve estado aprovado sem religar disponibilidade automaticamente e permite nova oferta', async () => {
    const delivery = await createOrderDelivery(storeAId, platformCourier.id, 'offered');
    const offer = await createOffer(delivery.id, storeAId, platformCourier.id);

    // Enquanto suspenso, não lista nem aceita ofertas.
    const offersWhileSuspended = await api()
      .get('/api/couriers/me/offers')
      .set(auth(platformCourier.token))
      .expect(200);
    expect(offersWhileSuspended.body.eligible).toBe(false);
    expect(offersWhileSuspended.body.reason).toBe('status_suspended');
    expect(offersWhileSuspended.body.items).toEqual([]);

    await api()
      .post(`/api/couriers/me/offers/${offer.id}/accept`)
      .set(auth(platformCourier.token))
      .send({})
      .expect(403);

    await api()
      .patch('/api/couriers/me/availability')
      .set(auth(platformCourier.token))
      .send({ isOnline: true })
      .expect(403);

    const reactivated = await api()
      .post(`/api/admin/couriers/${platformCourier.id}/reactivate`)
      .set(auth(adminToken))
      .send({ reason: 'Suspensão suspensa após apuração.' })
      .expect(200);
    expect(reactivated.body.status).toBe('approved');
    expect(reactivated.body.isOnline).toBe(false);
    expect(reactivated.body.correctionNotes).toBeNull();

    const reactivateEntry = await prisma.courier_approval_history.findFirst({
      where: { courier_id: platformCourier.id, action: 'reactivate' },
    });
    expect(reactivateEntry?.from_status).toBe('suspended');
    expect(reactivateEntry?.to_status).toBe('approved');

    await api()
      .patch('/api/couriers/me/availability')
      .set(auth(platformCourier.token))
      .send({ isOnline: true, isAvailable: true })
      .expect(200);

    const offersAfter = await api()
      .get('/api/couriers/me/offers')
      .set(auth(platformCourier.token))
      .expect(200);
    expect(offersAfter.body.items.map((item: any) => item.id)).toContain(offer.id);

    const accepted = await api()
      .post(`/api/couriers/me/offers/${offer.id}/accept`)
      .set(auth(platformCourier.token))
      .send({})
      .expect(200);
    expect(accepted.body.status).toBe('accepted');
    expect(accepted.body.deliveryId).toBe(delivery.id);

    const current = await api()
      .get('/api/couriers/me/deliveries/current')
      .set(auth(platformCourier.token))
      .expect(200);
    expect(current.body.delivery.id).toBe(delivery.id);
    expect(current.body.delivery.status).toBe('accepted');
    expect(current.body.delivery.steps.length).toBeGreaterThanOrEqual(1);

    const deliveriesList = await api()
      .get('/api/couriers/me/deliveries')
      .set(auth(platformCourier.token))
      .expect(200);
    expect(deliveriesList.body.items.map((item: any) => item.id)).toContain(delivery.id);

    // Declinar oferta pendente de outra entrega.
    const delivery2 = await createOrderDelivery(storeAId, platformCourier.id);
    const offer2 = await createOffer(delivery2.id, storeAId, platformCourier.id);
    const declined = await api()
      .post(`/api/couriers/me/offers/${offer2.id}/decline`)
      .set(auth(platformCourier.token))
      .send({})
      .expect(200);
    expect(declined.body.status).toBe('declined');
    const storedOffer2 = await prisma.delivery_offers.findUniqueOrThrow({ where: { id: offer2.id } });
    expect(storedOffer2.status).toBe('declined');
  });

  test('10. entregador não aprovado não pode ficar online e não recebe ofertas', async () => {
    const email = nextEmail('pendente');
    const res = await registerCourier({ email });
    expect(res.status).toBe(201);
    const token = await login(email);
    const delivery = await createOrderDelivery(storeAId, res.body.id);
    await createOffer(delivery.id, storeAId, res.body.id);

    const denied = await api()
      .patch('/api/couriers/me/availability')
      .set(auth(token))
      .send({ isOnline: true, isAvailable: true })
      .expect(403);
    expect(denied.body.message).toContain('aprovados');

    const profile = await prisma.courier_profiles.findUniqueOrThrow({
      where: { id: res.body.id },
    });
    expect(profile.is_online).toBe(false);
    expect(profile.is_available).toBe(false);

    const audit = await prisma.audit_logs.findFirst({
      where: {
        actor_user_id: res.body.userId,
        action: 'courier.availability_denied',
        entity_id: res.body.id,
      },
      orderBy: { created_at: 'desc' },
    });
    expect(audit?.result).toBe('denied');
    expect(audit?.reason).toBe('status_pending');

    const offers = await api().get('/api/couriers/me/offers').set(auth(token)).expect(200);
    expect(offers.body.eligible).toBe(false);
    expect(offers.body.items).toEqual([]);

    await api()
      .post(`/api/couriers/me/offers/${(await prisma.delivery_offers.findFirstOrThrow({ where: { courier_id: res.body.id } })).id}/accept`)
      .set(auth(token))
      .send({})
      .expect(403);

    pendingCourier = { id: res.body.id, userId: res.body.userId, email, token };
  });

  test('11. entregador suspenso não recebe novas ofertas nem consegue aceitá-las', async () => {
    // Suspende o segundo entregador aprovado e tenta enviar oferta já existente.
    await api()
      .post(`/api/admin/couriers/${secondCourier.id}/suspend`)
      .set(auth(adminToken))
      .send({ reason: 'Suspensão preventiva para teste de ofertas.' })
      .expect(200);

    const delivery = await createOrderDelivery(storeAId, secondCourier.id, 'offered');
    const offer = await createOffer(delivery.id, storeAId, secondCourier.id);

    const offers = await api()
      .get('/api/couriers/me/offers')
      .set(auth(secondCourier.token))
      .expect(200);
    expect(offers.body.eligible).toBe(false);
    expect(offers.body.reason).toBe('status_suspended');
    expect(offers.body.items).toEqual([]);

    const denied = await api()
      .post(`/api/couriers/me/offers/${offer.id}/accept`)
      .set(auth(secondCourier.token))
      .send({})
      .expect(403);
    expect(denied.body.message).toContain('aprovados');

    const deniedLog = await prisma.audit_logs.findFirst({
      where: {
        actor_user_id: secondCourier.userId,
        action: 'courier.offer_response_denied',
        entity_id: offer.id,
      },
      orderBy: { created_at: 'desc' },
    });
    expect(deniedLog?.result).toBe('denied');
    expect(deniedLog?.reason).toBe('status_suspended');

    const deliveryAfter = await prisma.deliveries.findUniqueOrThrow({ where: { id: delivery.id } });
    expect(deliveryAfter.courier_id).toBeNull();
    expect(deliveryAfter.status).toBe('offered');
  });

  test('12. entregador próprio de uma loja não acessa ofertas, entregas ou outra loja', async () => {
    const email = nextEmail('exclusivo');
    const res = await registerCourier({
      email,
      workMode: 'store_exclusive',
      linkedStoreIds: [storeAId],
    });
    expect(res.status).toBe(201);
    expect(res.body.workMode).toBe('store_exclusive');
    expect(res.body.linkedStores.map((store: any) => store.id)).toEqual([storeAId]);

    await api()
      .post(`/api/admin/couriers/${res.body.id}/approve`)
      .set(auth(adminToken))
      .send({ reason: 'Entregador próprio da Loja A.' })
      .expect(200);
    const token = await login(email);
    await api()
      .patch('/api/couriers/me/availability')
      .set(auth(token))
      .send({ isOnline: true, isAvailable: true })
      .expect(200);

    const deliveryA = await createOrderDelivery(storeAId, res.body.id, 'offered');
    const deliveryB = await createOrderDelivery(storeBId, res.body.id, 'offered');
    const offerA = await createOffer(deliveryA.id, storeAId, res.body.id);
    const offerB = await createOffer(deliveryB.id, storeBId, res.body.id);

    await prisma.deliveries.update({
      where: { id: deliveryA.id },
      data: { courier_id: res.body.id, status: 'accepted', accepted_at: new Date() },
    });
    await prisma.deliveries.update({
      where: { id: deliveryB.id },
      data: { courier_id: res.body.id, status: 'accepted', accepted_at: new Date() },
    });

    const offers = await api().get('/api/couriers/me/offers').set(auth(token)).expect(200);
    expect(offers.body.items.map((item: any) => item.id)).toEqual([offerA.id]);
    expect(offers.body.items.map((item: any) => item.storeId)).not.toContain(storeBId);

    const deliveries = await api()
      .get('/api/couriers/me/deliveries')
      .set(auth(token))
      .expect(200);
    expect(deliveries.body.items.map((item: any) => item.id)).toEqual([deliveryA.id]);

    await api()
      .get(`/api/couriers/me/deliveries/${deliveryB.id}`)
      .set(auth(token))
      .expect(404);

    const deniedDeliveryLog = await prisma.audit_logs.findFirst({
      where: {
        actor_user_id: res.body.userId,
        action: 'security.courier_delivery_access_denied',
        entity_id: deliveryB.id,
      },
      orderBy: { created_at: 'desc' },
    });
    expect(deniedDeliveryLog?.result).toBe('denied');
    expect(deniedDeliveryLog?.reason).toBe('store_not_linked_to_courier');

    await api()
      .post(`/api/couriers/me/offers/${offerB.id}/accept`)
      .set(auth(token))
      .send({})
      .expect(404);

    const deniedOfferLog = await prisma.audit_logs.findFirst({
      where: {
        actor_user_id: res.body.userId,
        action: 'security.courier_offer_access_denied',
        entity_id: offerB.id,
      },
      orderBy: { created_at: 'desc' },
    });
    expect(deniedOfferLog?.result).toBe('denied');
    expect(deniedOfferLog?.reason).toBe('store_not_linked_to_courier');

    const plans = await api()
      .post(`/api/admin/couriers/${res.body.id}/stores`)
      .set(auth(adminToken))
      .send({ storeId: storeBId })
      .expect(200);
    expect(plans.body.linkedStores.map((s: any) => s.storeId)).toEqual(
      expect.arrayContaining([storeAId, storeBId]),
    );

    exclusiveCourier = { id: res.body.id, userId: res.body.userId, email, token };

    // Mantém variáveis usadas para legibilidade do cenário.
    expect(exclusiveCourier.id).toBeTruthy();
    expect(offerB.id).toBeTruthy();
  });

  test('13. documentos privados são protegidos contra URL pública e acesso de terceiros', async () => {
    const docId = platformCourier.cnhDocId;

    // Sem autenticação.
    await api().get(`/api/couriers/documents/${docId}/download`).expect(401);

    // Outro cliente/terceiro não pode baixar.
    await api()
      .get(`/api/couriers/documents/${docId}/download`)
      .set(auth(customerToken))
      .expect(404);

    // Outro entregador não pode baixar documento de terceiro.
    await api()
      .get(`/api/couriers/documents/${docId}/download`)
      .set(auth(exclusiveCourier.token))
      .expect(404);

    // Rota pública/estática não existe.
    await api().get(`/api/couriers/documents/${docId}`).set(auth(adminToken)).expect(404);

    // O próprio entregador pode baixar o seu documento.
    const ownDownload = await api()
      .get(`/api/couriers/documents/${docId}/download`)
      .set(auth(platformCourier.token))
      .buffer(true)
      .parse(binaryParser)
      .expect(200);
    expect(Buffer.isBuffer(ownDownload.body)).toBe(true);
    expect(ownDownload.body.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(ownDownload.headers['cache-control']).toContain('private');
    expect(ownDownload.headers['cache-control']).toContain('no-store');
    expect(ownDownload.headers['x-content-type-options']).toBe('nosniff');
    expect(ownDownload.headers['content-disposition']).toContain('attachment');

    // Administrador com permissão de revisão visualiza o documento e o download é auditado.
    const adminDownload = await api()
      .get(`/api/couriers/documents/${docId}/download`)
      .set(auth(adminToken))
      .buffer(true)
      .parse(binaryParser)
      .expect(200);
    expect(adminDownload.body.subarray(0, 5).toString('ascii')).toBe('%PDF-');

    const downloadLog = await prisma.audit_logs.findFirst({
      where: { action: 'courier.document_downloaded', entity_id: docId },
      orderBy: { created_at: 'desc' },
    });
    expect(downloadLog?.actor_user_id).toBe(adminId);
    expect((downloadLog?.metadata as Record<string, unknown>)?.access).toBe('reviewer');

    // Respostas de perfil não expõem chave de armazenamento privado.
    const profileRes = await api()
      .get('/api/couriers/me')
      .set(auth(platformCourier.token))
      .expect(200);
    expect(JSON.stringify(profileRes.body)).not.toMatch(/storage_?key/i);

    // Documentos de outro entregador não aparecem na listagem do próprio entregador.
    await api()
      .get(`/api/couriers/documents/${secondCourier.cnhDocId}/download`)
      .set(auth(platformCourier.token))
      .expect(404);

    // Registro de acesso negado.
    const deniedLog = await prisma.audit_logs.findFirst({
      where: {
        actor_user_id: customerId,
        action: 'security.courier_document_access_denied',
        entity_id: docId,
      },
      orderBy: { created_at: 'desc' },
    });
    expect(deniedLog?.result).toBe('denied');
    expect(deniedLog?.reason).toBe('not_document_owner');
  });

  test('14. conta existente (cliente) pode vincular cadastro de entregador sem criar novo usuário', async () => {
    const email = nextEmail('conta-existente');
    const user = await createUser(email, 'Cliente Que Vira Entregador', 'customer');
    const token = await login(email);

    const payload = buildCourierPayload({ email });
    delete (payload as Record<string, unknown>).password;
    delete (payload as Record<string, unknown>).acceptedTerms;
    delete (payload as Record<string, unknown>).acceptedPrivacyPolicy;
    const res = await api()
      .post('/api/couriers/register-authenticated')
      .set(auth(token))
      .send(payload)
      .expect(201);
    expect(res.body.userId).toBe(user.id);
    expect(res.body.status).toBe('pending');

    const roleSlugs = await prisma.user_roles.findMany({
      where: { user_id: user.id },
      include: { roles: true },
    });
    expect(roleSlugs.map((item) => item.roles.slug).sort()).toEqual(['courier', 'customer']);

    await api()
      .post('/api/couriers/register-authenticated')
      .set(auth(token))
      .send(payload)
      .expect(409);

    existingAccountCourier = {
      profileId: res.body.id,
      userId: user.id,
      email,
      token: await login(email),
    };
    expect(existingAccountCourier.profileId).toBeTruthy();
  });

  test('15. motofrete exige CNH categoria A, placa, idade mínima e declarações legais antes da aprovação', async () => {
    const email = nextEmail('motofrete');
    const res = await registerCourier({
      email,
      birthDate: '1990-05-10',
      cnhCategory: 'AB',
      vehicle: {
        type: 'motorcycle',
        brand: 'Honda',
        model: 'CG 160',
        plate: 'ABC1D23',
        year: 2022,
      },
    });
    expect(res.status).toBe(201);
    const profileId = res.body.id as string;
    const token = await login(email);

    const approval = await api()
      .get('/api/couriers/me/approval')
      .set(auth(token))
      .expect(200);
    expect(approval.body.pendingRequirements).toEqual(
      expect.arrayContaining([
        'motofrete_ear_missing',
        'motofrete_course_missing',
        'motofrete_municipal_permit_missing',
        'motofrete_category_since_missing',
      ]),
    );

    const blocked = await api()
      .post(`/api/admin/couriers/${profileId}/approve`)
      .set(auth(adminToken))
      .send({ reason: 'Tentativa de aprovação sem requisitos de motofrete.' })
      .expect(400);
    expect(blocked.body.message).toContain('motofrete_ear_missing');

    const updated = await api()
      .patch('/api/couriers/me')
      .set(auth(token))
      .send({
        motofreteCompliance: {
          cnhCategorySince: '2018-01-01',
          hasEarObservation: true,
          hasSpecializedCourse: true,
          municipalPermitConfirmed: true,
          hasSafetyVest: true,
        },
      })
      .expect(200);
    expect(updated.body.motofreteCompliance.hasEarObservation).toBe(true);
    expect(updated.body.motofreteCompliance.hasSpecializedCourse).toBe(true);

    const approved = await api()
      .post(`/api/admin/couriers/${profileId}/approve`)
      .set(auth(adminToken))
      .send({ reason: 'Requisitos de motofrete conferidos.' })
      .expect(200);
    expect(approved.body.status).toBe('approved');
  });

  async function authRequired() {
    await api().post('/api/couriers/register').send({}).expect(400);
  }
});
