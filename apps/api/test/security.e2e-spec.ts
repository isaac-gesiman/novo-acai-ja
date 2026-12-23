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
import { AuditService } from '../src/modules/audit/audit.service';

const PASSWORD = 'SenhaForte123';

function binaryParser(
  res: NodeJS.ReadableStream,
  callback: (err: Error | null, body: Buffer) => void,
): void {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer | string) => {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  });
  res.on('end', () => callback(null, Buffer.concat(chunks)));
}

describe('Autorização, isolamento por loja e auditoria (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let auditService: AuditService;
  let httpServer: any;
  let privateStorageDir: string;

  let ownerA: { id: string; token: string };
  let ownerB: { id: string; token: string };
  let employee: { id: string; token: string };
  let courier1: { id: string; courierProfileId: string; token: string };
  let courier2: { id: string; courierProfileId: string; token: string };
  let customerA: { id: string; token: string };
  let customerB: { id: string; token: string };
  let superAdmin: { id: string; token: string };

  let storeAId: string;
  let storeBId: string;
  let employeeRoleId: string;

  let productAId: string;
  let productBId: string;
  let orderA1Id: string;
  let orderA2Id: string;
  let orderA3Id: string;
  let orderB1Id: string;
  let deliveryA1Id: string;
  let deliveryA2Id: string;
  let deliveryB1Id: string;
  let documentId: string;
  let documentStorageKey: string;

  const api = () => request(httpServer);
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  async function createUser(
    email: string,
    fullName: string,
    roleSlugs: string[],
  ): Promise<{ id: string; email: string }> {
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
    if (roles.length !== roleSlugs.length) {
      throw new Error(`Perfis ausentes no seed: ${roleSlugs.join(', ')}`);
    }
    await prisma.user_roles.createMany({
      data: roles.map((role) => ({
        user_id: user.id,
        role_id: role.id,
        granted_by_user_id: user.id,
      })),
    });
    return { id: user.id, email: user.email };
  }

  async function login(email: string): Promise<string> {
    const response = await api()
      .post('/api/auth/login')
      .send({ email, password: PASSWORD })
      .expect(200);
    return response.body.accessToken as string;
  }

  async function createStoreRole(
    storeId: string,
    slug: string,
    name: string,
    permissionSlugs: string[],
  ): Promise<string> {
    const role = await prisma.store_roles.create({
      data: { store_id: storeId, slug, name, is_system: false },
    });
    if (permissionSlugs.length > 0) {
      const permissions = await prisma.permissions.findMany({
        where: { slug: { in: permissionSlugs } },
      });
      if (permissions.length !== permissionSlugs.length) {
        throw new Error('Permissões ausentes no seed para a função de teste.');
      }
      await prisma.store_role_permissions.createMany({
        data: permissions.map((permission) => ({
          store_role_id: role.id,
          permission_id: permission.id,
        })),
      });
    }
    return role.id;
  }

  async function latestAudit(where: Record<string, unknown>) {
    return prisma.audit_logs.findFirst({
      where,
      orderBy: { created_at: 'desc' },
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
    auditService = app.get(AuditService);
    httpServer = app.getHttpServer();

    // Remove dados de domínio de execuções anteriores sem tocar em papéis/permissões do seed.
    await prisma.$executeRawUnsafe('TRUNCATE TABLE users CASCADE');

    const roleCount = await prisma.roles.count();
    const permissionCount = await prisma.permissions.count();
    if (roleCount !== 5 || permissionCount !== 42) {
      throw new Error(
        `Banco de teste sem seed atualizado (papéis=${roleCount}, permissões=${permissionCount}).`,
      );
    }

    const ownerAUser = await createUser('dono.a@teste.local', 'Dono Loja A', ['store_admin']);
    const ownerBUser = await createUser('dono.b@teste.local', 'Dono Loja B', ['store_admin']);
    const employeeUser = await createUser('funcionario.a@teste.local', 'Funcionário Loja A', [
      'store_employee',
    ]);
    const courier1User = await createUser('entregador.1@teste.local', 'Entregador Um', ['courier']);
    const courier2User = await createUser('entregador.2@teste.local', 'Entregador Dois', ['courier']);
    const customerAUser = await createUser('cliente.a@teste.local', 'Cliente A', ['customer']);
    const customerBUser = await createUser('cliente.b@teste.local', 'Cliente B', ['customer']);
    const superAdminUser = await createUser('super@teste.local', 'Superadministrador', [
      'super_admin',
    ]);

    const storeA = await prisma.stores.create({
      data: {
        owner_user_id: ownerAUser.id,
        name: 'Loja A',
        legal_name: 'Loja A Ltda',
        document_type: 'cnpj',
        document_number: '11111111000101',
        slug: 'loja-a',
        status: 'approved',
        is_enabled: true,
        approved_at: new Date(),
      },
    });
    const storeB = await prisma.stores.create({
      data: {
        owner_user_id: ownerBUser.id,
        name: 'Loja B',
        legal_name: 'Loja B Ltda',
        document_type: 'cnpj',
        document_number: '22222222000102',
        slug: 'loja-b',
        status: 'approved',
        is_enabled: true,
        approved_at: new Date(),
      },
    });
    storeAId = storeA.id;
    storeBId = storeB.id;

    employeeRoleId = await createStoreRole(storeA.id, 'funcionario', 'Funcionário', [
      'store_orders.view',
      'store_catalog.view',
    ]);
    await prisma.store_members.create({
      data: {
        store_id: storeA.id,
        user_id: employeeUser.id,
        store_role_id: employeeRoleId,
        status: 'active',
        joined_at: new Date(),
      },
    });

    const courierProfile1 = await prisma.courier_profiles.create({
      data: {
        user_id: courier1User.id,
        cnh_number: '12345678900',
        cnh_category: 'B',
        status: 'approved',
        approved_at: new Date(),
      },
    });
    const courierProfile2 = await prisma.courier_profiles.create({
      data: {
        user_id: courier2User.id,
        cnh_number: '98765432100',
        cnh_category: 'B',
        status: 'approved',
        approved_at: new Date(),
      },
    });
    await prisma.store_couriers.create({
      data: {
        store_id: storeA.id,
        courier_id: courierProfile1.id,
        status: 'active',
      },
    });

    const productA = await prisma.products.create({
      data: {
        store_id: storeA.id,
        name: 'Açaí da Loja A',
        slug: 'acai-loja-a',
        product_kind: 'acai_tradicional',
        straw_policy: 'never',
        mix_style: 'layered',
        base_price_cents: 2000n,
      },
    });
    const productB = await prisma.products.create({
      data: {
        store_id: storeB.id,
        name: 'Açaí da Loja B',
        slug: 'acai-loja-b',
        product_kind: 'acai_tradicional',
        straw_policy: 'never',
        mix_style: 'layered',
        base_price_cents: 2500n,
      },
    });
    productAId = productA.id;
    productBId = productB.id;

    async function createOrder(
      orderCode: string,
      storeId: string,
      customerId: string,
      totalCents: bigint,
      status: 'received' | 'ready' = 'received',
    ) {
      return prisma.orders.create({
        data: {
          order_code: orderCode,
          store_id: storeId,
          customer_id: customerId,
          status,
          fulfillment_type: 'pickup',
          payment_method: 'pix',
          subtotal_cents: totalCents,
          discount_cents: 0n,
          delivery_fee_cents: 0n,
          total_cents: totalCents,
          store_snapshot: { name: 'Loja' },
          customer_snapshot: { name: 'Cliente' },
        },
      });
    }

    const orderA1 = await createOrder('SEC-A1', storeA.id, customerAUser.id, 1000n, 'received');
    const orderA2 = await createOrder('SEC-A2', storeA.id, customerAUser.id, 1500n, 'ready');
    const orderA3 = await createOrder('SEC-A3', storeA.id, customerBUser.id, 2000n, 'ready');
    const orderB1 = await createOrder('SEC-B1', storeB.id, customerBUser.id, 5000n, 'received');
    orderA1Id = orderA1.id;
    orderA2Id = orderA2.id;
    orderA3Id = orderA3.id;
    orderB1Id = orderB1.id;

    const deliveryA1 = await prisma.deliveries.create({
      data: {
        order_id: orderA2.id,
        store_id: storeA.id,
        courier_id: courierProfile1.id,
        status: 'accepted',
        delivery_fee_cents: 500n,
        courier_amount_cents: 500n,
      },
    });
    const deliveryA2 = await prisma.deliveries.create({
      data: {
        order_id: orderA3.id,
        store_id: storeA.id,
        courier_id: courierProfile2.id,
        status: 'accepted',
        delivery_fee_cents: 600n,
        courier_amount_cents: 600n,
      },
    });
    const deliveryB1 = await prisma.deliveries.create({
      data: {
        order_id: orderB1.id,
        store_id: storeB.id,
        courier_id: courierProfile1.id,
        status: 'accepted',
        delivery_fee_cents: 700n,
        courier_amount_cents: 700n,
      },
    });
    deliveryA1Id = deliveryA1.id;
    deliveryA2Id = deliveryA2.id;
    deliveryB1Id = deliveryB1.id;

    await prisma.payments.createMany({
      data: [
        {
          store_id: storeA.id,
          order_id: orderA1.id,
          customer_id: customerAUser.id,
          provider: 'teste',
          provider_payment_id: 'pay-a1',
          method: 'pix',
          status: 'paid',
          amount_cents: 1000n,
          store_amount_cents: 800n,
          delivery_fee_cents: 0n,
          courier_amount_cents: 0n,
          platform_fee_cents: 200n,
          paid_at: new Date(),
        },
        {
          store_id: storeB.id,
          order_id: orderB1.id,
          customer_id: customerBUser.id,
          provider: 'teste',
          provider_payment_id: 'pay-b1',
          method: 'pix',
          status: 'paid',
          amount_cents: 5000n,
          store_amount_cents: 4000n,
          delivery_fee_cents: 0n,
          courier_amount_cents: 0n,
          platform_fee_cents: 1000n,
          paid_at: new Date(),
        },
      ],
    });

    await prisma.store_financial_accounts.createMany({
      data: [
        {
          store_id: storeA.id,
          provider: 'teste',
          provider_recipient_id: 'rec-a',
          holder_name: 'Loja A',
          holder_document_masked: '**.**.0001-**',
        },
        {
          store_id: storeB.id,
          provider: 'teste',
          provider_recipient_id: 'rec-b',
          holder_name: 'Loja B',
          holder_document_masked: '**.**.0002-**',
        },
      ],
    });

    ownerA = { id: ownerAUser.id, token: await login(ownerAUser.email) };
    ownerB = { id: ownerBUser.id, token: await login(ownerBUser.email) };
    employee = { id: employeeUser.id, token: await login(employeeUser.email) };
    courier1 = {
      id: courier1User.id,
      courierProfileId: courierProfile1.id,
      token: await login(courier1User.email),
    };
    courier2 = {
      id: courier2User.id,
      courierProfileId: courierProfile2.id,
      token: await login(courier2User.email),
    };
    customerA = { id: customerAUser.id, token: await login(customerAUser.email) };
    customerB = { id: customerBUser.id, token: await login(customerBUser.email) };
    superAdmin = { id: superAdminUser.id, token: await login(superAdminUser.email) };
  });

  afterAll(async () => {
    if (app) await app.close();
    if (privateStorageDir && fs.existsSync(privateStorageDir)) {
      fs.rmSync(privateStorageDir, { recursive: true, force: true });
    }
  });

  test('cliente não acessa painel de loja e tentativa é auditada', async () => {
    await api()
      .get(`/api/stores/${storeAId}/orders`)
      .set(auth(customerA.token))
      .expect(403);

    const log = await latestAudit({
      actor_user_id: customerA.id,
      action: 'security.store_access_denied',
    });
    expect(log).toBeTruthy();
    expect(log?.result).toBe('denied');
    expect(log?.reason).toBe('profile_not_allowed');
    expect(log?.store_id).toBe(storeAId);
  });

  test('lojista da Loja A não acessa dados da Loja B e vice-versa', async () => {
    const ordersA = await api()
      .get(`/api/stores/${storeAId}/orders`)
      .set(auth(ownerA.token))
      .expect(200);
    expect(ordersA.body.items.map((item: any) => item.id)).toEqual(
      expect.arrayContaining([orderA1Id, orderA2Id, orderA3Id]),
    );
    expect(ordersA.body.items.map((item: any) => item.id)).not.toContain(orderB1Id);

    // Mudar o storeId da URL para a Loja B.
    await api()
      .get(`/api/stores/${storeBId}/orders`)
      .set(auth(ownerA.token))
      .expect(403);
    const deniedLog = await latestAudit({
      actor_user_id: ownerA.id,
      action: 'security.store_access_denied',
    });
    expect(deniedLog?.result).toBe('denied');
    expect(deniedLog?.reason).toBe('not_linked_to_store');

    // Manter o storeId da Loja A e trocar o orderId por um pedido da Loja B.
    await api()
      .get(`/api/stores/${storeAId}/orders/${orderB1Id}`)
      .set(auth(ownerA.token))
      .expect(404);
    const crossLog = await latestAudit({
      actor_user_id: ownerA.id,
      action: 'security.cross_store_access_denied',
    });
    expect(crossLog?.result).toBe('denied');
    expect(crossLog?.reason).toBe('resource_store_mismatch');
    expect((crossLog?.metadata as Record<string, unknown>)?.resourceStoreId).toBe(storeBId);

    // Produto de outra loja via URL da Loja A.
    await api()
      .get(`/api/stores/${storeAId}/products/${productBId}`)
      .set(auth(ownerA.token))
      .expect(404);
    await api()
      .patch(`/api/stores/${storeAId}/products/${productBId}`)
      .set(auth(ownerA.token))
      .send({ name: 'Tentativa cruzada' })
      .expect(404);
    await api()
      .delete(`/api/stores/${storeAId}/products/${productBId}`)
      .set(auth(ownerA.token))
      .expect(404);

    const productB = await prisma.products.findUniqueOrThrow({ where: { id: productBId } });
    expect(productB.name).toBe('Açaí da Loja B');
    expect(productB.deleted_at).toBeNull();

    // Listagens e financeiro da Loja A não misturam dados da Loja B.
    const productsA = await api()
      .get(`/api/stores/${storeAId}/products`)
      .set(auth(ownerA.token))
      .expect(200);
    expect(productsA.body.items.map((item: any) => item.id)).toContain(productAId);
    expect(productsA.body.items.map((item: any) => item.id)).not.toContain(productBId);

    const financeA = await api()
      .get(`/api/stores/${storeAId}/finance/summary`)
      .set(auth(ownerA.token))
      .expect(200);
    expect(financeA.body.paidAmountCents).toBe(1000);

    const bankA = await api()
      .get(`/api/stores/${storeAId}/finance/bank-accounts`)
      .set(auth(ownerA.token))
      .expect(200);
    expect(bankA.body.items).toHaveLength(1);
    expect(bankA.body.items[0].holderName).toBe('Loja A');

    const deliveriesA = await api()
      .get(`/api/stores/${storeAId}/deliveries`)
      .set(auth(ownerA.token))
      .expect(200);
    expect(deliveriesA.body.items.map((item: any) => item.id)).toEqual(
      expect.arrayContaining([deliveryA1Id, deliveryA2Id]),
    );
    expect(deliveriesA.body.items.map((item: any) => item.id)).not.toContain(deliveryB1Id);

    const reportA = await api()
      .get(`/api/stores/${storeAId}/reports/summary`)
      .set(auth(ownerA.token))
      .expect(200);
    expect(reportA.body.ordersCount).toBe(3);
    expect(reportA.body.nonCancelledOrdersTotalCents).toBe(4500);

    const reportB = await api()
      .get(`/api/stores/${storeBId}/reports/summary`)
      .set(auth(ownerB.token))
      .expect(200);
    expect(reportB.body.ordersCount).toBe(1);
    expect(reportB.body.nonCancelledOrdersTotalCents).toBe(5000);

    const bankB = await api()
      .get(`/api/stores/${storeBId}/finance/bank-accounts`)
      .set(auth(ownerB.token))
      .expect(200);
    expect(bankB.body.items).toHaveLength(1);
    expect(bankB.body.items[0].holderName).toBe('Loja B');

    await api()
      .get(`/api/stores/${storeBId}/products`)
      .set(auth(ownerB.token))
      .expect(200)
      .expect((response) => {
        const ids = response.body.items.map((item: any) => item.id);
        expect(ids).toContain(productBId);
        expect(ids).not.toContain(productAId);
      });
  });

  test('funcionário só executa ações autorizadas pelo proprietário e nunca recebe permissões administrativas/financeiras automáticas', async () => {
    await api().get(`/api/stores/${storeAId}/orders`).set(auth(employee.token)).expect(200);
    await api().get(`/api/stores/${storeAId}/products`).set(auth(employee.token)).expect(200);
    await api().get(`/api/stores/${storeAId}/panel`).set(auth(employee.token)).expect(200);

    // Sem autorização explícita: não aceita pedido, não vê financeiro/relatórios/equipe.
    await api()
      .post(`/api/stores/${storeAId}/orders/${orderA1Id}/accept`)
      .set(auth(employee.token))
      .send({})
      .expect(403);
    const missingPermissionLog = await latestAudit({
      actor_user_id: employee.id,
      action: 'security.store_access_denied',
      result: 'denied',
    });
    expect(missingPermissionLog?.reason).toBe('missing_store_permission');

    await api()
      .get(`/api/stores/${storeAId}/finance/summary`)
      .set(auth(employee.token))
      .expect(403);
    await api()
      .get(`/api/stores/${storeAId}/finance/bank-accounts`)
      .set(auth(employee.token))
      .expect(403);
    await api()
      .get(`/api/stores/${storeAId}/reports/summary`)
      .set(auth(employee.token))
      .expect(403);
    await api()
      .get(`/api/stores/${storeAId}/members`)
      .set(auth(employee.token))
      .expect(403);
    await api()
      .post(`/api/stores/${storeAId}/roles`)
      .set(auth(employee.token))
      .send({ slug: 'auto-admin', name: 'Auto Admin', permissions: ['store_finance.bank_data.view'] })
      .expect(403);

    const adminOnlyInitialLog = await latestAudit({
      actor_user_id: employee.id,
      action: 'security.store_access_denied',
      result: 'denied',
    });
    expect(adminOnlyInitialLog?.reason).toBe('admin_only_permission');

    // Funcionário de Loja A não acessa Loja B.
    await api().get(`/api/stores/${storeBId}/orders`).set(auth(employee.token)).expect(403);
    const crossStoreLog = await latestAudit({
      actor_user_id: employee.id,
      action: 'security.store_access_denied',
    });
    expect(crossStoreLog?.reason).toBe('not_linked_to_store');

    // Proprietário autoriza explicitamente aceitar pedidos, financeiro (resumo), relatórios
    // e tenta incluir permissões exclusivas de administrador para provar que são bloqueadas.
    await api()
      .patch(`/api/stores/${storeAId}/roles/${employeeRoleId}`)
      .set(auth(ownerA.token))
      .send({
        permissions: [
          'store_orders.view',
          'store_catalog.view',
          'store_orders.accept',
          'store_finance.view',
          'store_reports.view',
          'store_finance.bank_data.view',
          'store_members.manage',
        ],
      })
      .expect(200);

    await api()
      .post(`/api/stores/${storeAId}/orders/${orderA1Id}/accept`)
      .set(auth(employee.token))
      .send({})
      .expect(200);

    await api()
      .get(`/api/stores/${storeAId}/finance/summary`)
      .set(auth(employee.token))
      .expect(200);
    await api()
      .get(`/api/stores/${storeAId}/reports/summary`)
      .set(auth(employee.token))
      .expect(200);

    // Mesmo configurado na função da loja, dados bancários e administração de membros
    // exigem perfil STORE_ADMIN/SUPER_ADMIN.
    await api()
      .get(`/api/stores/${storeAId}/finance/bank-accounts`)
      .set(auth(employee.token))
      .expect(403);
    const adminOnlyBankLog = await latestAudit({
      actor_user_id: employee.id,
      action: 'security.store_access_denied',
    });
    expect(adminOnlyBankLog?.reason).toBe('admin_only_permission');

    await api()
      .get(`/api/stores/${storeAId}/members`)
      .set(auth(employee.token))
      .expect(403);
    const adminOnlyMembersLog = await latestAudit({
      actor_user_id: employee.id,
      action: 'security.store_access_denied',
    });
    expect(adminOnlyMembersLog?.reason).toBe('admin_only_permission');

    // Outras lojas continuam bloqueadas após a alteração de permissões da Loja A.
    await api().get(`/api/stores/${storeBId}/finance/summary`).set(auth(employee.token)).expect(403);
  });

  test('cliente acessa apenas os próprios pedidos e não acessa pedido de terceiro por troca de ID', async () => {
    const list = await api().get('/api/orders').set(auth(customerA.token)).expect(200);
    const ids = list.body.items.map((item: any) => item.id);
    expect(ids).toEqual(expect.arrayContaining([orderA1Id, orderA2Id]));
    expect(ids).not.toContain(orderA3Id);
    expect(ids).not.toContain(orderB1Id);

    await api().get(`/api/orders/${orderA1Id}`).set(auth(customerA.token)).expect(200);

    await api().get(`/api/orders/${orderA3Id}`).set(auth(customerA.token)).expect(404);
    const deniedLog = await latestAudit({
      actor_user_id: customerA.id,
      action: 'security.order_access_denied',
    });
    expect(deniedLog?.result).toBe('denied');
    expect(deniedLog?.reason).toBe('not_order_owner');
    expect(deniedLog?.entity_id).toBe(orderA3Id);

    // O pedido de outro cliente continua acessível apenas ao dono.
    await api().get(`/api/orders/${orderA3Id}`).set(auth(customerB.token)).expect(200);
    await api().get(`/api/orders/${orderB1Id}`).set(auth(customerA.token)).expect(404);

    await api().get(`/api/stores/${storeAId}/orders`).set(auth(customerA.token)).expect(403);
  });

  test('usuário não consegue se autopromover nem atribuir perfis', async () => {
    await api()
      .patch('/api/users/me')
      .set(auth(customerA.token))
      .send({ profiles: ['SUPER_ADMIN'] })
      .expect(400);

    await api()
      .put(`/api/users/${customerA.id}/roles`)
      .set(auth(customerA.token))
      .send({ profiles: ['SUPER_ADMIN'] })
      .expect(403);

    const deniedLog = await latestAudit({
      actor_user_id: customerA.id,
      action: 'security.permission_denied',
    });
    expect(deniedLog?.result).toBe('denied');
    expect(deniedLog?.reason).toBe('missing_platform_permission');
    expect((deniedLog?.metadata as Record<string, unknown>)?.missingPermissions).toEqual([
      'roles.manage',
    ]);

    const roles = await prisma.user_roles.findMany({
      where: { user_id: customerA.id },
      include: { roles: true },
    });
    expect(roles.map((item) => item.roles.slug)).toEqual(['customer']);
  });

  test('entregador acessa apenas as próprias entregas e não invade entregas de outro entregador ou de loja não vinculada', async () => {
    const ownList = await api()
      .get('/api/couriers/me/deliveries')
      .set(auth(courier1.token))
      .expect(200);
    const ownIds = ownList.body.items.map((item: any) => item.id);
    expect(ownIds).toContain(deliveryA1Id);
    expect(ownIds).not.toContain(deliveryA2Id);
    // Entregador vinculado à Loja A não lista entrega privada da Loja B.
    expect(ownIds).not.toContain(deliveryB1Id);

    await api()
      .get(`/api/couriers/me/deliveries/${deliveryA1Id}`)
      .set(auth(courier1.token))
      .expect(200);

    // Entrega de outro entregador na mesma loja.
    await api()
      .get(`/api/couriers/me/deliveries/${deliveryA2Id}`)
      .set(auth(courier1.token))
      .expect(404);
    const otherCourierLog = await latestAudit({
      actor_user_id: courier1.id,
      action: 'security.courier_delivery_access_denied',
    });
    expect(otherCourierLog?.result).toBe('denied');
    expect(otherCourierLog?.reason).toBe('delivery_assigned_to_another_courier');

    // Entrega atribuída ao próprio entregador, mas de loja à qual ele não está vinculado.
    await api()
      .get(`/api/couriers/me/deliveries/${deliveryB1Id}`)
      .set(auth(courier1.token))
      .expect(404);
    const otherStoreLog = await latestAudit({
      actor_user_id: courier1.id,
      action: 'security.courier_delivery_access_denied',
    });
    expect(otherStoreLog?.result).toBe('denied');
    expect(otherStoreLog?.reason).toBe('store_not_linked_to_courier');

    const earnings = await api()
      .get('/api/couriers/me/earnings')
      .set(auth(courier1.token))
      .expect(200);
    expect(earnings.body.activeCount).toBe(1);
    expect(earnings.body.activeAmountCents).toBe(500);

    // O outro entregador acessa a própria entrega.
    await api()
      .get(`/api/couriers/me/deliveries/${deliveryA2Id}`)
      .set(auth(courier2.token))
      .expect(200);

    await api().get('/api/couriers/me').set(auth(customerA.token)).expect(403);
  });

  test('documentos privados de entregador só são baixados por usuários autorizados e sem URL pública', async () => {
    const pngBytes = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48,
      0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00,
      0x00, 0x1f, 0x15, 0xc4, 0x89,
    ]);

    const upload = await api()
      .post('/api/couriers/me/documents')
      .set(auth(courier1.token))
      .send({
        type: 'cnh',
        fileName: 'cnh-entregador.png',
        mimeType: 'image/png',
        contentBase64: pngBytes.toString('base64'),
      })
      .expect(201);

    documentId = upload.body.id;
    expect(documentId).toBeTruthy();
    expect(upload.body.storageKey).toBeUndefined();
    expect(upload.body.url).toBeUndefined();
    expect(upload.body.publicUrl).toBeUndefined();
    expect(JSON.stringify(upload.body)).not.toContain('courier-documents/');

    const stored = await prisma.courier_documents.findUniqueOrThrow({
      where: { id: documentId },
    });
    documentStorageKey = stored.storage_key;
    expect(documentStorageKey).toMatch(/^courier-documents\/[0-9a-f-]+\.png$/);
    const storedPath = path.join(privateStorageDir, ...documentStorageKey.split('/'));
    expect(fs.existsSync(storedPath)).toBe(true);

    const list = await api()
      .get('/api/couriers/me/documents')
      .set(auth(courier1.token))
      .expect(200);
    expect(list.body.items.map((item: any) => item.id)).toContain(documentId);
    expect(JSON.stringify(list.body)).not.toContain('courier-documents/');
    expect(JSON.stringify(list.body)).not.toContain(documentStorageKey);

    // Sem autenticação.
    await api().get(`/api/couriers/documents/${documentId}/download`).expect(401);

    // Cliente, outro entregador e lojista sem permissão de revisão não podem baixar.
    for (const token of [customerA.token, courier2.token, ownerA.token]) {
      await api()
        .get(`/api/couriers/documents/${documentId}/download`)
        .set(auth(token))
        .expect(404);
    }
    const deniedLog = await latestAudit({
      actor_user_id: ownerA.id,
      action: 'security.courier_document_access_denied',
    });
    expect(deniedLog?.result).toBe('denied');
    expect(deniedLog?.reason).toBe('not_document_owner');
    expect(deniedLog?.entity_id).toBe(documentId);

    // O próprio entregador baixa o arquivo privado.
    const ownDownload = await api()
      .get(`/api/couriers/documents/${documentId}/download`)
      .set(auth(courier1.token))
      .buffer(true)
      .parse(binaryParser as any)
      .expect(200);
    expect(ownDownload.headers['content-type']).toContain('image/png');
    expect(ownDownload.headers['cache-control']).toContain('no-store');
    expect(Buffer.compare(ownDownload.body as Buffer, pngBytes)).toBe(0);

    const ownDownloadLog = await latestAudit({
      actor_user_id: courier1.id,
      action: 'courier.document_downloaded',
    });
    expect(ownDownloadLog?.result).toBe('success');
    expect((ownDownloadLog?.metadata as Record<string, unknown>)?.access).toBe('owner');

    // Revisor com permissão global (superadministrador) pode baixar e fica auditado.
    const reviewDownload = await api()
      .get(`/api/couriers/documents/${documentId}/download`)
      .set(auth(superAdmin.token))
      .buffer(true)
      .parse(binaryParser as any)
      .expect(200);
    expect(Buffer.compare(reviewDownload.body as Buffer, pngBytes)).toBe(0);
    const reviewLog = await latestAudit({
      actor_user_id: superAdmin.id,
      action: 'courier.document_downloaded',
    });
    expect((reviewLog?.metadata as Record<string, unknown>)?.access).toBe('reviewer');

    // Nenhum log de auditoria pode conter a chave privada de armazenamento.
    const docLogs = await prisma.audit_logs.findMany({ where: { entity_id: documentId } });
    expect(docLogs.length).toBeGreaterThanOrEqual(3);
    expect(JSON.stringify(docLogs)).not.toContain(documentStorageKey);
    expect(JSON.stringify(docLogs)).not.toContain('courier-documents/');
  });

  test('auditoria registra responsável, ação, entidade, resultado e motivo, e remove dados sensíveis', async () => {
    const response = await api()
      .get('/api/audit-logs?result=denied&limit=100')
      .set(auth(superAdmin.token))
      .expect(200);
    expect(response.body.total).toBeGreaterThan(0);
    expect(response.body.items.length).toBeGreaterThan(0);
    for (const item of response.body.items) {
      expect(item.result).toBe('denied');
      expect(item.action).toBeTruthy();
      expect(item.createdAt).toBeTruthy();
      expect(item.reason).toBeTruthy();
    }
    const actions = new Set(response.body.items.map((item: any) => item.action));
    expect(actions.has('security.store_access_denied')).toBe(true);
    expect(actions.has('security.cross_store_access_denied')).toBe(true);
    expect(actions.has('security.order_access_denied')).toBe(true);
    expect(actions.has('security.courier_delivery_access_denied')).toBe(true);
    expect(actions.has('security.courier_document_access_denied')).toBe(true);
    expect(actions.has('security.permission_denied')).toBe(true);

    await api().get('/api/audit-logs').set(auth(customerA.token)).expect(403);
    await api().get('/api/audit-logs').set(auth(ownerA.token)).expect(403);

    // Verifica também que a auditoria nunca persiste segredos/chaves/dados completos de cartão.
    await auditService.log({
      actorUserId: superAdmin.id,
      action: 'security.sanitization_test',
      entityType: 'test',
      result: 'success',
      metadata: {
        password: 'SenhaSecreta123',
        token: 'token-secreto',
        storageKey: 'courier-documents/segredo.png',
        cardNumber: '4111111111111111',
      },
      afterData: { secret: 'segredo', apiKey: 'chave' },
    });
    const sanitized = await prisma.audit_logs.findFirstOrThrow({
      where: { action: 'security.sanitization_test' },
    });
    const metadata = sanitized.metadata as Record<string, unknown>;
    expect(metadata.password).toBe('[REDACTED]');
    expect(metadata.token).toBe('[REDACTED]');
    expect(metadata.storageKey).toBe('[REDACTED]');
    expect(metadata.cardNumber).toBe('[REDACTED]');
    const afterData = sanitized.after_data as Record<string, unknown>;
    expect(afterData.secret).toBe('[REDACTED]');
    expect(afterData.apiKey).toBe('[REDACTED]');
    expect(JSON.stringify(sanitized)).not.toContain('SenhaSecreta123');
    expect(JSON.stringify(sanitized)).not.toContain('4111111111111111');
    expect(JSON.stringify(sanitized)).not.toContain('courier-documents/segredo.png');
  });

  test('superadministrador acessa lojas conforme permissões globais e lojista não acessa auditoria', async () => {
    const orders = await api()
      .get(`/api/stores/${storeAId}/orders`)
      .set(auth(superAdmin.token))
      .expect(200);
    expect(orders.body.items.length).toBeGreaterThanOrEqual(3);

    const audit = await api()
      .get(`/api/stores/${storeAId}/orders`)
      .set(auth(ownerA.token))
      .expect(200);
    expect(audit.status).toBe(200);

    // Lojista não possui permissão global de auditoria.
    await api().get('/api/audit-logs').set(auth(ownerA.token)).expect(403);
  });
});
