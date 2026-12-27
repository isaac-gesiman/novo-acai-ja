import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';
import { hashPassword } from '../src/common/utils/password.util';

const PASSWORD = 'SenhaForte123';

describe('Funcionários e entregadores vinculados às lojas (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let httpServer: any;

  let ownerA: { id: string; token: string };
  let ownerB: { id: string; token: string };
  let candidateUser: { id: string; email: string; token: string };
  let spareUser: { id: string; email: string; token: string };
  let approvedCourier: { id: string; courierId: string; email: string; token: string };
  let pendingCourier: { id: string; courierId: string; email: string; token: string };
  let customer: { id: string; token: string };

  let storeAId: string;
  let storeBId: string;
  let orderAId: string;
  let orderA2Id: string;
  let deliveryAId: string;
  let deliveryBId: string;

  let adminRoleId: string;
  let candidateMemberId: string;
  let registeredEmployeeId: string;
  let registeredEmployeeUserId: string;
  let candidateLinkAId: string;

  const api = () => request(httpServer);
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  async function createUser(email: string, fullName: string, roleSlugs: string[]) {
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
    return { id: user.id, email: user.email, token: loginRes.body.accessToken as string };
  }

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) {
      throw new Error('Defina DATABASE_URL antes de executar os testes.');
    }

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();

    prisma = app.get(PrismaService);
    httpServer = app.getHttpServer();

    await prisma.$executeRawUnsafe('TRUNCATE TABLE users CASCADE');

    ownerA = await createUser('ownera.team@novoacaija.test', 'Lojista A', ['store_admin']);
    ownerB = await createUser('ownerb.team@novoacaija.test', 'Lojista B', ['store_admin']);
    candidateUser = await createUser('func.team@novoacaija.test', 'Funcionário Convidado', [
      'customer',
    ]);
    spareUser = await createUser('spare.team@novoacaija.test', 'Usuário Reserva', ['customer']);
    customer = await createUser('cli.team@novoacaija.test', 'Cliente Pedido', ['customer']);

    const courierUserApproved = await createUser(
      'entregador.ok@novoacaija.test',
      'Entregador Aprovado',
      ['courier'],
    );
    const courierProfileApproved = await prisma.courier_profiles.create({
      data: {
        user_id: courierUserApproved.id,
        cnh_number: '12345678900',
        cnh_category: 'AB',
        status: 'approved',
        approved_at: new Date(),
        work_mode: 'store_exclusive',
        is_online: true,
        is_available: true,
      },
    });
    approvedCourier = {
      id: courierUserApproved.id,
      courierId: courierProfileApproved.id,
      email: courierUserApproved.email,
      token: courierUserApproved.token,
    };

    const courierUserPending = await createUser(
      'entregador.pend@novoacaija.test',
      'Entregador Pendente',
      ['courier'],
    );
    const courierProfilePending = await prisma.courier_profiles.create({
      data: {
        user_id: courierUserPending.id,
        cnh_number: '99887766554',
        cnh_category: 'A',
        status: 'pending',
        work_mode: 'platform',
      },
    });
    pendingCourier = {
      id: courierUserPending.id,
      courierId: courierProfilePending.id,
      email: courierUserPending.email,
      token: courierUserPending.token,
    };

    const storeA = await prisma.stores.create({
      data: {
        owner_user_id: ownerA.id,
        name: 'Loja Team A',
        legal_name: 'Loja Team A Ltda',
        document_type: 'cnpj',
        document_number: '11222333000181',
        slug: 'loja-team-a',
        status: 'approved',
        is_enabled: true,
        approved_at: new Date(),
      },
    });
    storeAId = storeA.id;

    const storeB = await prisma.stores.create({
      data: {
        owner_user_id: ownerB.id,
        name: 'Loja Team B',
        legal_name: 'Loja Team B Ltda',
        document_type: 'cnpj',
        document_number: '11444777000161',
        slug: 'loja-team-b',
        status: 'approved',
        is_enabled: true,
        approved_at: new Date(),
      },
    });
    storeBId = storeB.id;

    const orderA = await prisma.orders.create({
      data: {
        order_code: 'NAJ-TEAM-A1',
        store_id: storeAId,
        customer_id: customer.id,
        status: 'received',
        fulfillment_type: 'delivery',
        payment_method: 'pix',
        subtotal_cents: 2500n,
        discount_cents: 0n,
        delivery_fee_cents: 500n,
        total_cents: 3000n,
        delivery_address_snapshot: {
          postalCode: '01310-100',
          street: 'Avenida Paulista',
          number: '1000',
          neighborhood: 'Bela Vista',
          city: 'São Paulo',
          state: 'SP',
        },
        store_snapshot: { name: 'Loja Team A' },
        customer_snapshot: { name: 'Cliente Pedido' },
      },
    });
    orderAId = orderA.id;

    const orderA2 = await prisma.orders.create({
      data: {
        order_code: 'NAJ-TEAM-A2',
        store_id: storeAId,
        customer_id: customer.id,
        status: 'received',
        fulfillment_type: 'pickup',
        payment_method: 'pix',
        subtotal_cents: 1500n,
        discount_cents: 0n,
        delivery_fee_cents: 0n,
        total_cents: 1500n,
        store_snapshot: { name: 'Loja Team A' },
        customer_snapshot: { name: 'Cliente Pedido' },
      },
    });
    orderA2Id = orderA2.id;

    const orderB = await prisma.orders.create({
      data: {
        order_code: 'NAJ-TEAM-B1',
        store_id: storeBId,
        customer_id: customer.id,
        status: 'received',
        fulfillment_type: 'delivery',
        payment_method: 'pix',
        subtotal_cents: 3000n,
        discount_cents: 0n,
        delivery_fee_cents: 600n,
        total_cents: 3600n,
        delivery_address_snapshot: {
          postalCode: '01310-100',
          street: 'Avenida Paulista',
          number: '1000',
          neighborhood: 'Bela Vista',
          city: 'São Paulo',
          state: 'SP',
        },
        store_snapshot: { name: 'Loja Team B' },
        customer_snapshot: { name: 'Cliente Pedido' },
      },
    });

    const delA = await prisma.deliveries.create({
      data: {
        order_id: orderA.id,
        store_id: storeAId,
        courier_id: approvedCourier.courierId,
        status: 'delivered',
        delivery_fee_cents: 500n,
        courier_amount_cents: 500n,
        delivered_at: new Date(),
      },
    });
    deliveryAId = delA.id;

    const delB = await prisma.deliveries.create({
      data: {
        order_id: orderB.id,
        store_id: storeBId,
        courier_id: approvedCourier.courierId,
        status: 'assigned',
        delivery_fee_cents: 600n,
        courier_amount_cents: 600n,
      },
    });
    deliveryBId = delB.id;
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  test('convite de funcionário, aceitação, permissões individuais, revogação, bloqueio financeiro e isolamento', async () => {
    // Loja B não pode gerenciar equipe da Loja A.
    await api()
      .post(`/api/stores/${storeAId}/members/invite`)
      .set(auth(ownerB.token))
      .send({ email: spareUser.email })
      .expect(403);

    // 1. Convite de funcionário com permissões específicas (sem financeiro/admin).
    const inviteRes = await api()
      .post(`/api/stores/${storeAId}/members/invite`)
      .set(auth(ownerA.token))
      .send({
        email: candidateUser.email,
        permissions: ['store_orders.view', 'store_orders.accept', 'store_catalog.view'],
      })
      .expect(201);

    candidateMemberId = inviteRes.body.id as string;
    expect(inviteRes.body.status).toBe('invited');

    // Antes de aceitar, funcionário ainda não acessa o painel da loja.
    await api()
      .get(`/api/stores/${storeAId}/orders`)
      .set(auth(candidateUser.token))
      .expect(403);

    // 2. Funcionário lista e aceita o convite.
    const invList = await api()
      .get('/api/users/me/store-invitations')
      .set(auth(candidateUser.token))
      .expect(200);
    expect(invList.body.items.some((i: any) => i.memberId === candidateMemberId)).toBe(true);

    const acceptRes = await api()
      .post(`/api/users/me/store-invitations/${candidateMemberId}/accept`)
      .set(auth(candidateUser.token))
      .expect(200);
    expect(acceptRes.body.status).toBe('active');

    // Aceite não pode ser repetido.
    await api()
      .post(`/api/users/me/store-invitations/${candidateMemberId}/accept`)
      .set(auth(candidateUser.token))
      .expect(400);

    // 3. Permissão concedida funciona.
    await api()
      .get(`/api/stores/${storeAId}/orders`)
      .set(auth(candidateUser.token))
      .expect(200);
    await api()
      .get(`/api/stores/${storeAId}/products`)
      .set(auth(candidateUser.token))
      .expect(200);
    await api()
      .post(`/api/stores/${storeAId}/orders/${orderAId}/accept`)
      .set(auth(candidateUser.token))
      .send({})
      .expect(200);

    // 4. Permissão negada (não tem store_catalog.manage nem store_orders.prepare).
    await api()
      .post(`/api/stores/${storeAId}/products`)
      .set(auth(candidateUser.token))
      .send({ name: 'Açaí Teste', basePriceCents: 1500 })
      .expect(403);
    await api()
      .post(`/api/stores/${storeAId}/orders/${orderAId}/prepare`)
      .set(auth(candidateUser.token))
      .send({})
      .expect(403);

    // 6. Funcionário tentando acessar financeiro, assinatura, equipe, funções e entregadores -> 403.
    for (const path of [
      `/api/stores/${storeAId}/finance/summary`,
      `/api/stores/${storeAId}/finance/bank-accounts`,
      `/api/stores/${storeAId}/subscription`,
      `/api/stores/${storeAId}/reports/summary`,
      `/api/stores/${storeAId}/members`,
      `/api/stores/${storeAId}/roles`,
      `/api/stores/${storeAId}/couriers`,
      `/api/stores/${storeAId}/activity-history`,
      `/api/stores/${storeAId}/settings`,
    ]) {
      await api().get(path).set(auth(candidateUser.token)).expect(403);
    }

    // Funcionário não altera o próprio nível de acesso/permissões.
    await api()
      .patch(`/api/stores/${storeAId}/members/${candidateMemberId}`)
      .set(auth(candidateUser.token))
      .send({ status: 'active' })
      .expect(403);
    await api()
      .patch(`/api/stores/${storeAId}/members/${candidateMemberId}/permissions`)
      .set(auth(candidateUser.token))
      .send({ permissions: ['store_finance.view'] })
      .expect(403);

    // Não permite atribuir permissão administrativa/financeira exclusiva a funcionário.
    await api()
      .patch(`/api/stores/${storeAId}/members/${candidateMemberId}/permissions`)
      .set(auth(ownerA.token))
      .send({ permissions: ['store_orders.view', 'store_finance.bank_data.view'] })
      .expect(400);

    // Função da loja com permissão exclusiva também não pode ser atribuída a funcionário.
    const adminRole = await api()
      .post(`/api/stores/${storeAId}/roles`)
      .set(auth(ownerA.token))
      .send({
        slug: 'admin-financeiro',
        name: 'Administrativo Financeiro',
        permissions: ['store_finance.bank_data.view', 'store_members.manage'],
      })
      .expect(201);
    adminRoleId = adminRole.body.id as string;

    await api()
      .patch(`/api/stores/${storeAId}/members/${candidateMemberId}`)
      .set(auth(ownerA.token))
      .send({ storeRoleId: adminRoleId })
      .expect(400);
    await api()
      .post(`/api/stores/${storeAId}/members/invite`)
      .set(auth(ownerA.token))
      .send({ email: spareUser.email, storeRoleId: adminRoleId })
      .expect(400);
    await api()
      .post(`/api/stores/${storeAId}/members`)
      .set(auth(ownerA.token))
      .send({ userId: spareUser.id, storeRoleId: adminRoleId })
      .expect(400);
    await api()
      .post(`/api/stores/${storeAId}/members/register`)
      .set(auth(ownerA.token))
      .send({
        fullName: 'Tentativa Admin',
        email: 'admin.tentativa@novoacaija.test',
        password: PASSWORD,
        permissions: ['store_orders.view', 'store_finance.bank_data.view'],
      })
      .expect(400);

    // 5. Revogação de permissão (remove aceitar e catálogo; concede preparo).
    const revoked = await api()
      .patch(`/api/stores/${storeAId}/members/${candidateMemberId}/permissions`)
      .set(auth(ownerA.token))
      .send({ permissions: ['store_orders.view', 'store_orders.prepare'] })
      .expect(200);
    expect(revoked.body.role.permissions).toEqual([
      'store_orders.prepare',
      'store_orders.view',
    ]);

    await api()
      .post(`/api/stores/${storeAId}/orders/${orderA2Id}/accept`)
      .set(auth(candidateUser.token))
      .send({})
      .expect(403);
    await api()
      .get(`/api/stores/${storeAId}/products`)
      .set(auth(candidateUser.token))
      .expect(403);

    // Permissão de preparo concedida passa a valer; marcar pronto não foi concedido.
    await api()
      .post(`/api/stores/${storeAId}/orders/${orderAId}/prepare`)
      .set(auth(candidateUser.token))
      .send({})
      .expect(200);
    await api()
      .post(`/api/stores/${storeAId}/orders/${orderAId}/ready`)
      .set(auth(candidateUser.token))
      .send({})
      .expect(403);

    // 7. Funcionário tentando acessar outra loja -> 403.
    await api()
      .get(`/api/stores/${storeBId}/orders`)
      .set(auth(candidateUser.token))
      .expect(403);
    await api()
      .get(`/api/stores/${storeBId}/finance/summary`)
      .set(auth(candidateUser.token))
      .expect(403);

    // Cadastro individual de segundo funcionário com conta e senha próprias.
    const regEmp = await api()
      .post(`/api/stores/${storeAId}/members/register`)
      .set(auth(ownerA.token))
      .send({
        fullName: 'Atendente Individual',
        email: 'atendente.indiv@novoacaija.test',
        password: PASSWORD,
        permissions: ['store_catalog.view'],
      })
      .expect(201);
    expect(regEmp.body.status).toBe('active');
    registeredEmployeeId = regEmp.body.id as string;
    registeredEmployeeUserId = regEmp.body.userId as string;

    // Conta individual consegue autenticar e só acessa o que foi autorizado.
    const employeeLogin = await api()
      .post('/api/auth/login')
      .send({ email: 'atendente.indiv@novoacaija.test', password: PASSWORD })
      .expect(200);
    const employeeToken = employeeLogin.body.accessToken as string;
    await api()
      .get(`/api/stores/${storeAId}/products`)
      .set(auth(employeeToken))
      .expect(200);
    await api()
      .get(`/api/stores/${storeAId}/orders`)
      .set(auth(employeeToken))
      .expect(403);

    // Permissão financeira explícita libera apenas o resumo autorizado, nunca dados bancários.
    await api()
      .patch(`/api/stores/${storeAId}/members/${registeredEmployeeId}/permissions`)
      .set(auth(ownerA.token))
      .send({ permissions: ['store_catalog.view', 'store_finance.view'] })
      .expect(200);
    await api()
      .get(`/api/stores/${storeAId}/finance/summary`)
      .set(auth(employeeToken))
      .expect(200);
    await api()
      .get(`/api/stores/${storeAId}/finance/bank-accounts`)
      .set(auth(employeeToken))
      .expect(403);

    // Desativação/reativação revoga e devolve o acesso imediatamente.
    await api()
      .patch(`/api/stores/${storeAId}/members/${candidateMemberId}`)
      .set(auth(ownerA.token))
      .send({ status: 'suspended' })
      .expect(200);
    await api()
      .get(`/api/stores/${storeAId}/orders`)
      .set(auth(candidateUser.token))
      .expect(403);
    await api()
      .patch(`/api/stores/${storeAId}/members/${candidateMemberId}`)
      .set(auth(ownerA.token))
      .send({ status: 'active' })
      .expect(200);
    await api()
      .get(`/api/stores/${storeAId}/orders`)
      .set(auth(candidateUser.token))
      .expect(200);

    // Remoção revoga o acesso do funcionário cadastrado.
    await api()
      .delete(`/api/stores/${storeAId}/members/${registeredEmployeeId}`)
      .set(auth(ownerA.token))
      .expect(200);
    await api()
      .get(`/api/stores/${storeAId}/products`)
      .set(auth(employeeToken))
      .expect(403);

    // Convite pendente não pode ser suspenso/ativado sem aceite; recusa fica removida.
    const legacyInvite = await api()
      .post(`/api/stores/${storeAId}/members`)
      .set(auth(ownerA.token))
      .send({ userId: spareUser.id, storeRoleId: revoked.body.role.id })
      .expect(201);
    expect(legacyInvite.body.status).toBe('invited');
    const spareMemberId = legacyInvite.body.id as string;

    await api()
      .patch(`/api/stores/${storeAId}/members/${spareMemberId}`)
      .set(auth(ownerA.token))
      .send({ status: 'suspended' })
      .expect(400);
    await api()
      .post(`/api/users/me/store-invitations/${spareMemberId}/decline`)
      .set(auth(spareUser.token))
      .expect(200);
    await api()
      .patch(`/api/stores/${storeAId}/members/${spareMemberId}`)
      .set(auth(ownerA.token))
      .send({ status: 'active' })
      .expect(400);
    await api()
      .patch(`/api/stores/${storeAId}/members/${spareMemberId}`)
      .set(auth(ownerA.token))
      .send({ status: 'suspended' })
      .expect(400);

    // Histórico de atividades da loja registra as ações da equipe.
    const actRes = await api()
      .get(`/api/stores/${storeAId}/activity-history?limit=100`)
      .set(auth(ownerA.token))
      .expect(200);
    const actions = actRes.body.items.map((a: any) => a.action);
    for (const expectedAction of [
      'store.member_invited',
      'store.member_invitation_accepted',
      'store.member_invitation_declined',
      'store.member_permissions_updated',
      'store.member_updated',
      'store.employee_registered',
      'store.member_removed',
    ]) {
      expect(actions).toContain(expectedAction);
    }
  });

  test('múltiplos vínculos têm permissões independentes por loja', async () => {
    // Funcionário já ativo na Loja A é convidado pela Loja B com outra permissão.
    await api()
      .post(`/api/stores/${storeBId}/members/invite`)
      .set(auth(ownerB.token))
      .send({
        email: candidateUser.email,
        permissions: ['store_catalog.view'],
      })
      .expect(201);

    // Antes de aceitar o convite da Loja B, não acessa a Loja B.
    await api()
      .get(`/api/stores/${storeBId}/products`)
      .set(auth(candidateUser.token))
      .expect(403);

    const invitations = await api()
      .get('/api/users/me/store-invitations')
      .set(auth(candidateUser.token))
      .expect(200);
    const storeBInvitation = invitations.body.items.find(
      (item: any) => item.storeId === storeBId,
    );
    expect(storeBInvitation).toBeTruthy();

    await api()
      .post(`/api/users/me/store-invitations/${storeBInvitation.memberId}/accept`)
      .set(auth(candidateUser.token))
      .expect(200);

    // Loja A: pedidos permitido, catálogo negado. Loja B: catálogo permitido, pedidos negado.
    await api()
      .get(`/api/stores/${storeAId}/orders`)
      .set(auth(candidateUser.token))
      .expect(200);
    await api()
      .get(`/api/stores/${storeAId}/products`)
      .set(auth(candidateUser.token))
      .expect(403);
    await api()
      .get(`/api/stores/${storeBId}/products`)
      .set(auth(candidateUser.token))
      .expect(200);
    await api()
      .get(`/api/stores/${storeBId}/orders`)
      .set(auth(candidateUser.token))
      .expect(403);

    // Alterar permissões na Loja A não altera as permissões na Loja B.
    await api()
      .patch(`/api/stores/${storeAId}/members/${candidateMemberId}/permissions`)
      .set(auth(ownerA.token))
      .send({ permissions: ['store_catalog.view'] })
      .expect(200);
    await api()
      .get(`/api/stores/${storeAId}/products`)
      .set(auth(candidateUser.token))
      .expect(200);
    await api()
      .get(`/api/stores/${storeBId}/products`)
      .set(auth(candidateUser.token))
      .expect(200);
    await api()
      .get(`/api/stores/${storeBId}/orders`)
      .set(auth(candidateUser.token))
      .expect(403);

    // Loja B não consegue alterar membro da Loja A pela URL da própria loja.
    await api()
      .patch(`/api/stores/${storeBId}/members/${candidateMemberId}/permissions`)
      .set(auth(ownerB.token))
      .send({ permissions: ['store_orders.view'] })
      .expect(404);

    // Restaura permissão de pedidos na Loja A para os testes seguintes.
    await api()
      .patch(`/api/stores/${storeAId}/members/${candidateMemberId}/permissions`)
      .set(auth(ownerA.token))
      .send({ permissions: ['store_orders.view'] })
      .expect(200);
  });

  test('vínculo de entregador: aprovação da plataforma, aceite, isolamento, suspensão e desvinculação', async () => {
    // Loja não pode aprovar cadastro de entregador (documentos legais são da plataforma).
    await api()
      .post(`/api/admin/couriers/${pendingCourier.courierId}/approve`)
      .set(auth(ownerA.token))
      .send({ reason: 'Tentativa da loja' })
      .expect(403);
    const pendingAfter = await prisma.courier_profiles.findUniqueOrThrow({
      where: { id: pendingCourier.courierId },
    });
    expect(pendingAfter.status).toBe('pending');

    // Loja não pode vincular entregador pendente na aprovação da plataforma.
    await api()
      .post(`/api/stores/${storeAId}/couriers/invite`)
      .set(auth(ownerA.token))
      .send({ courierId: pendingCourier.courierId })
      .expect(400);
    await api()
      .post(`/api/stores/${storeAId}/couriers/invite`)
      .set(auth(ownerA.token))
      .send({ email: pendingCourier.email })
      .expect(400);

    // Loja B não pode convidar entregador usando a URL da Loja A.
    await api()
      .post(`/api/stores/${storeAId}/couriers/invite`)
      .set(auth(ownerB.token))
      .send({ courierId: approvedCourier.courierId })
      .expect(403);

    // 8. Loja A convida entregador aprovado.
    const inviteRes = await api()
      .post(`/api/stores/${storeAId}/couriers/invite`)
      .set(auth(ownerA.token))
      .send({ courierId: approvedCourier.courierId })
      .expect(201);
    candidateLinkAId = inviteRes.body.id as string;
    expect(inviteRes.body.status).toBe('invited');

    // Loja não pode forçar ativação sem aceite do entregador.
    await api()
      .patch(`/api/stores/${storeAId}/couriers/${candidateLinkAId}/status`)
      .set(auth(ownerA.token))
      .send({ status: 'active' })
      .expect(400);

    // Entregador lista e aceita o convite da Loja A.
    const courierInvList = await api()
      .get('/api/couriers/me/store-invitations')
      .set(auth(approvedCourier.token))
      .expect(200);
    expect(courierInvList.body.items.some((i: any) => i.linkId === candidateLinkAId)).toBe(true);

    const acceptLink = await api()
      .post(`/api/couriers/me/store-invitations/${candidateLinkAId}/accept`)
      .set(auth(approvedCourier.token))
      .expect(200);
    expect(acceptLink.body.status).toBe('active');

    // Entregador consulta lojas autorizadas e a loja consulta entregadores vinculados.
    const myStores = await api()
      .get('/api/couriers/me/stores')
      .set(auth(approvedCourier.token))
      .expect(200);
    expect(myStores.body.items.map((s: any) => s.storeId)).toEqual([storeAId]);

    const storeCouriers = await api()
      .get(`/api/stores/${storeAId}/couriers`)
      .set(auth(ownerA.token))
      .expect(200);
    const linked = storeCouriers.body.items.find(
      (c: any) => c.courierId === approvedCourier.courierId,
    );
    expect(linked).toBeTruthy();
    expect(linked.status).toBe('active');
    expect(linked.courierStatus).toBe('approved');
    expect(linked.isAvailable).toBe(true);

    // Loja consulta histórico e lista de entregas apenas da própria loja.
    const storeDelHistory = await api()
      .get(`/api/stores/${storeAId}/deliveries/history`)
      .set(auth(ownerA.token))
      .expect(200);
    expect(storeDelHistory.body.items.some((d: any) => d.id === deliveryAId)).toBe(true);
    expect(storeDelHistory.body.items.some((d: any) => d.id === deliveryBId)).toBe(false);

    // 10. Entregador próprio vê apenas entregas da loja autorizada.
    await api()
      .get(`/api/couriers/me/deliveries/${deliveryAId}`)
      .set(auth(approvedCourier.token))
      .expect(200);
    await api()
      .get(`/api/couriers/me/deliveries/${deliveryBId}`)
      .set(auth(approvedCourier.token))
      .expect(404);

    const deniedDeliveryLog = await prisma.audit_logs.findFirst({
      where: {
        actor_user_id: approvedCourier.id,
        action: 'security.courier_delivery_access_denied',
        entity_id: deliveryBId,
      },
      orderBy: { created_at: 'desc' },
    });
    expect(deniedDeliveryLog?.result).toBe('denied');
    expect(deniedDeliveryLog?.reason).toBe('store_not_linked_to_courier');

    const courierDeliveries = await api()
      .get('/api/couriers/me/deliveries')
      .set(auth(approvedCourier.token))
      .expect(200);
    expect(courierDeliveries.body.items.map((d: any) => d.id)).toEqual([deliveryAId]);

    const earnings = await api()
      .get('/api/couriers/me/earnings')
      .set(auth(approvedCourier.token))
      .expect(200);
    expect(earnings.body.deliveredCount).toBe(1);
    expect(earnings.body.activeCount).toBe(0);

    // Loja B não pode alterar/remover vínculo da Loja A.
    await api()
      .delete(`/api/stores/${storeBId}/couriers/${candidateLinkAId}`)
      .set(auth(ownerB.token))
      .expect(404);

    // Suspensão do vínculo revoga o acesso imediatamente; reativação o devolve.
    await api()
      .patch(`/api/stores/${storeAId}/couriers/${candidateLinkAId}/status`)
      .set(auth(ownerA.token))
      .send({ status: 'suspended' })
      .expect(200);
    await api()
      .get(`/api/couriers/me/deliveries/${deliveryAId}`)
      .set(auth(approvedCourier.token))
      .expect(404);

    // Se o cadastro do entregador não estiver aprovado, a loja não reativa o vínculo.
    await prisma.courier_profiles.update({
      where: { id: approvedCourier.courierId },
      data: { status: 'suspended', is_online: false, is_available: false },
    });
    await api()
      .patch(`/api/stores/${storeAId}/couriers/${candidateLinkAId}/status`)
      .set(auth(ownerA.token))
      .send({ status: 'active' })
      .expect(400);
    await prisma.courier_profiles.update({
      where: { id: approvedCourier.courierId },
      data: { status: 'approved', is_online: true, is_available: true },
    });
    await api()
      .patch(`/api/stores/${storeAId}/couriers/${candidateLinkAId}/status`)
      .set(auth(ownerA.token))
      .send({ status: 'active' })
      .expect(200);
    await api()
      .get(`/api/couriers/me/deliveries/${deliveryAId}`)
      .set(auth(approvedCourier.token))
      .expect(200);

    // 9. Desvinculação pela Loja A revoga acesso às entregas daquela loja.
    const unlinkRes = await api()
      .delete(`/api/stores/${storeAId}/couriers/${candidateLinkAId}`)
      .set(auth(ownerA.token))
      .expect(200);
    expect(unlinkRes.body.status).toBe('removed');

    await api()
      .get(`/api/couriers/me/deliveries/${deliveryAId}`)
      .set(auth(approvedCourier.token))
      .expect(404);
    const storesAfterUnlink = await api()
      .get('/api/couriers/me/stores')
      .set(auth(approvedCourier.token))
      .expect(200);
    expect(storesAfterUnlink.body.items).toEqual([]);

    // Vínculo removido não pode ser reativado ou suspenso sem novo convite aceito.
    await api()
      .patch(`/api/stores/${storeAId}/couriers/${candidateLinkAId}/status`)
      .set(auth(ownerA.token))
      .send({ status: 'active' })
      .expect(400);
    await api()
      .patch(`/api/stores/${storeAId}/couriers/${candidateLinkAId}/status`)
      .set(auth(ownerA.token))
      .send({ status: 'suspended' })
      .expect(400);

    // Loja A reenvia convite por e-mail; entregador recusa.
    const reInvite = await api()
      .post(`/api/stores/${storeAId}/couriers/invite`)
      .set(auth(ownerA.token))
      .send({ email: approvedCourier.email })
      .expect(201);
    expect(reInvite.body.status).toBe('invited');
    const reInviteId = reInvite.body.id as string;

    const declined = await api()
      .post(`/api/couriers/me/store-invitations/${reInviteId}/decline`)
      .set(auth(approvedCourier.token))
      .expect(200);
    expect(declined.body.status).toBe('removed');
    await api()
      .post(`/api/couriers/me/store-invitations/${reInviteId}/accept`)
      .set(auth(approvedCourier.token))
      .expect(400);

    // Histórico da loja registra o ciclo do vínculo.
    const history = await api()
      .get(`/api/stores/${storeAId}/activity-history?action=courier`)
      .set(auth(ownerA.token))
      .expect(200);
    const historyActions = history.body.items.map((item: any) => item.action);
    expect(historyActions).toEqual(
      expect.arrayContaining([
        'store.courier_invited',
        'store.courier_link_status_updated',
        'courier.store_invitation_accepted',
        'courier.store_invitation_declined',
      ]),
    );

    // Aceite exige entregador aprovado e loja aprovada/habilitada no momento do aceite.
    const thirdInvite = await api()
      .post(`/api/stores/${storeAId}/couriers/invite`)
      .set(auth(ownerA.token))
      .send({ courierId: approvedCourier.courierId })
      .expect(201);
    const thirdInviteId = thirdInvite.body.id as string;

    await prisma.courier_profiles.update({
      where: { id: approvedCourier.courierId },
      data: { status: 'suspended', is_online: false, is_available: false },
    });
    await api()
      .post(`/api/couriers/me/store-invitations/${thirdInviteId}/accept`)
      .set(auth(approvedCourier.token))
      .expect(403);
    await prisma.courier_profiles.update({
      where: { id: approvedCourier.courierId },
      data: { status: 'approved', is_online: true, is_available: true },
    });

    await prisma.stores.update({
      where: { id: storeAId },
      data: { is_enabled: false },
    });
    await api()
      .post(`/api/couriers/me/store-invitations/${thirdInviteId}/accept`)
      .set(auth(approvedCourier.token))
      .expect(400);
    await api()
      .post(`/api/stores/${storeAId}/couriers/invite`)
      .set(auth(ownerA.token))
      .send({ email: approvedCourier.email })
      .expect(400);
    await prisma.stores.update({
      where: { id: storeAId },
      data: { is_enabled: true },
    });

    const acceptedThird = await api()
      .post(`/api/couriers/me/store-invitations/${thirdInviteId}/accept`)
      .set(auth(approvedCourier.token))
      .expect(200);
    expect(acceptedThird.body.status).toBe('active');
    const storesAfterReaccept = await api()
      .get('/api/couriers/me/stores')
      .set(auth(approvedCourier.token))
      .expect(200);
    expect(storesAfterReaccept.body.items.map((s: any) => s.storeId)).toEqual([storeAId]);
  });
});
