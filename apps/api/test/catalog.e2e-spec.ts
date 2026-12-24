import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';
import { hashPassword } from '../src/common/utils/password.util';

const PASSWORD = 'SenhaForte123';

describe('Catálogo, ingredientes e personalização por loja (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let httpServer: any;

  let ownerA: { id: string; token: string };
  let ownerB: { id: string; token: string };
  let employee: { id: string; token: string };
  let customer: { id: string; token: string };

  let storeAId: string;
  let storeBId: string;
  let pendingStoreId: string;
  let disabledStoreId: string;
  let storeASlug: string;
  let storePendingSlug: string;
  let storeDisabledSlug: string;

  let ingredientCategoryBySlug: Record<string, string>;
  let acaiCremosoId: string;
  let bananaId: string;
  let bananaVariantId: string;
  let secondVariantId: string;
  let ingredientBId: string;
  let variantBId: string;

  let categoryAId: string;
  let categoryTempId: string;
  let categoryInactiveId: string;

  let productAId: string;
  let productBId: string;
  let productVitaminaId: string;
  let productHiddenId: string;
  let productInactiveCategoryId: string;
  let productInactiveId: string;

  let size300Id: string;
  let size500Id: string;
  let size700Id: string;
  let tempSizeId: string;
  let sizeVitaminaId: string;

  let productVariantId: string;
  let secondProductVariantId: string;
  let inactiveProductVariantId: string;

  let linkBananaId: string;
  let linkAcaiInactiveId: string;

  let stepId: string;
  let tempStepId: string;
  let group1Id: string;
  let group2Id: string;
  let group3Id: string;
  let group4Id: string;
  let stepBId: string;
  let groupBId: string;
  let optionBananaId: string;
  let optionMorangoId: string;
  let optionCremeId: string;

  let attachmentGroup1Id: string;
  let attachmentGroup2Id: string;
  let attachmentGroup3Id: string;
  let limit300Group1Id: string;
  let limit500Group2Id: string;

  const api = () => request(httpServer);
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  async function createUser(email: string, fullName: string, roleSlug: string) {
    const user = await prisma.users.create({
      data: {
        email,
        password_hash: await hashPassword(PASSWORD),
        full_name: fullName,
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

  async function login(email: string): Promise<string> {
    const response = await api()
      .post('/api/auth/login')
      .send({ email, password: PASSWORD })
      .expect(200);
    return response.body.accessToken as string;
  }

  async function latestAudit(where: Record<string, unknown>) {
    return prisma.audit_logs.findFirst({
      where,
      orderBy: { created_at: 'desc' },
    });
  }

  async function createStore(input: {
    ownerUserId: string;
    name: string;
    slug: string;
    documentNumber: string;
    status?: 'approved' | 'pending';
    isEnabled?: boolean;
  }) {
    return prisma.stores.create({
      data: {
        owner_user_id: input.ownerUserId,
        name: input.name,
        legal_name: `${input.name} Ltda`,
        document_type: 'cnpj',
        document_number: input.documentNumber,
        slug: input.slug,
        status: input.status ?? 'approved',
        is_enabled: input.isEnabled ?? true,
        approved_at: (input.status ?? 'approved') === 'approved' ? new Date() : null,
      },
    });
  }

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) {
      throw new Error('Defina DATABASE_URL apontando para um banco de teste antes de executar os testes.');
    }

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

    const ownerAUser = await createUser('catalogo.dono.a@teste.local', 'Dono Catálogo A', 'store_admin');
    const ownerBUser = await createUser('catalogo.dono.b@teste.local', 'Dono Catálogo B', 'store_admin');
    const employeeUser = await createUser(
      'catalogo.funcionario.a@teste.local',
      'Funcionário Catálogo A',
      'store_employee',
    );
    const customerUser = await createUser('catalogo.cliente@teste.local', 'Cliente Catálogo', 'customer');

    const timestamp = Date.now();
    storeASlug = `catalogo-loja-a-${timestamp}`;
    storePendingSlug = `catalogo-pendente-${timestamp}`;
    storeDisabledSlug = `catalogo-desabilitada-${timestamp}`;

    const storeA = await createStore({
      ownerUserId: ownerAUser.id,
      name: 'Loja A Catálogo',
      slug: storeASlug,
      documentNumber: '11222333000181',
    });
    const storeB = await createStore({
      ownerUserId: ownerBUser.id,
      name: 'Loja B Catálogo',
      slug: `catalogo-loja-b-${timestamp}`,
      documentNumber: '11444777000161',
    });
    const pendingStore = await createStore({
      ownerUserId: ownerBUser.id,
      name: 'Loja Pendente Catálogo',
      slug: storePendingSlug,
      documentNumber: '11111111000101',
      status: 'pending',
      isEnabled: true,
    });
    const disabledStore = await createStore({
      ownerUserId: ownerBUser.id,
      name: 'Loja Desabilitada Catálogo',
      slug: storeDisabledSlug,
      documentNumber: '22222222000102',
      status: 'approved',
      isEnabled: false,
    });
    storeAId = storeA.id;
    storeBId = storeB.id;
    pendingStoreId = pendingStore.id;
    disabledStoreId = disabledStore.id;

    const storeRole = await prisma.store_roles.create({
      data: {
        store_id: storeAId,
        slug: 'visualiza-catalogo',
        name: 'Visualiza catálogo',
        is_system: false,
      },
    });
    const viewPermission = await prisma.permissions.findUniqueOrThrow({
      where: { slug: 'store_catalog.view' },
    });
    await prisma.store_role_permissions.create({
      data: { store_role_id: storeRole.id, permission_id: viewPermission.id },
    });
    await prisma.store_members.create({
      data: {
        store_id: storeAId,
        user_id: employeeUser.id,
        store_role_id: storeRole.id,
        status: 'active',
        joined_at: new Date(),
      },
    });

    ownerA = { id: ownerAUser.id, token: await login(ownerAUser.email) };
    ownerB = { id: ownerBUser.id, token: await login(ownerBUser.email) };
    employee = { id: employeeUser.id, token: await login(employeeUser.email) };
    customer = { id: customerUser.id, token: await login(customerUser.email) };
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  test('1. catálogo de referência pública expõe 143 ingredientes, 213 variantes, 10 categorias, 4 modelos e 9 tamanhos sem inferir alergênicos', async () => {
    const reference = await api().get('/api/catalog/reference').expect(200);
    expect(reference.body.totals).toEqual({
      ingredients: 143,
      variants: 213,
      categories: 10,
      productTemplates: 4,
    });
    expect(reference.body.source).toContain('manifesto.json');
    expect(reference.body.disclaimer).toContain('Não indicam disponibilidade');
    expect(reference.body.ingredients).toHaveLength(143);
    expect(reference.body.categories).toHaveLength(10);
    expect(reference.body.suggestedSizes).toHaveLength(9);
    expect(reference.body.suggestedSizes.map((size: any) => size.volumeMl)).toEqual([
      300, 400, 500, 700, 1000, 1200, 1500, 1700, 2000,
    ]);
    expect(reference.body.suggestedSizes.filter((size: any) => size.isDefault)).toHaveLength(1);

    const acai = reference.body.ingredients.find((item: any) => item.slug === 'acai-cremoso');
    expect(acai.name).toBe('Açaí Cremoso');
    expect(acai.categorySlug).toBe('acai');
    expect(acai.variants).toEqual([]);
    expect(acai.allergens).toBeUndefined();
    expect(acai.priceCents).toBeUndefined();

    const oreo = reference.body.ingredients.find((item: any) => item.slug === 'oreo-tradicional');
    expect(oreo.name).toBe('Oreo Tradicional');
    expect(oreo.variants.map((variant: any) => variant.key)).toEqual(['inteiro', 'pedacos', 'farelo']);
    expect(oreo.variants.map((variant: any) => variant.name)).toEqual(['Inteiro', 'Pedaços', 'Farelo']);
    expect(reference.body.ingredients.some((item: any) => item.slug === 'vitamina-de-banana')).toBe(true);
    expect(reference.body.ingredients.some((item: any) => item.slug === 'negresco-tradicional')).toBe(true);

    expect(reference.body.productTemplates.map((item: any) => item.name)).toEqual(
      expect.arrayContaining([
        'Açaí Tradicional',
        'Vitamina de Banana',
        'Vitamina de Morango',
        'Vitamina de Açaí',
      ]),
    );
    const traditional = reference.body.productTemplates.find((item: any) => item.slug === 'acai-tradicional');
    expect(traditional).toMatchObject({
      productKind: 'acai_tradicional',
      strawPolicy: 'never',
      mixStyle: 'layered',
      requiresCustomizer: true,
    });

    const categories = await api().get('/api/catalog/ingredient-categories').expect(200);
    expect(categories.body.items).toHaveLength(10);
    expect(categories.body.items.map((item: any) => item.slug)).toEqual(
      expect.arrayContaining([
        'acai',
        'frutas',
        'cremes',
        'coberturas',
        'complementos',
        'barras',
        'bombons',
        'wafer',
        'oreo_biscoitos',
        'outros',
      ]),
    );
    ingredientCategoryBySlug = Object.fromEntries(
      categories.body.items.map((item: any) => [item.slug, item.id]),
    );
    expect(ingredientCategoryBySlug.frutas).toBeTruthy();
  });

  test('2. importação do catálogo de referência cria itens inativos sem sobrescrever configurados e é idempotente', async () => {
    await api()
      .post(`/api/stores/${storeAId}/catalog/ingredients/import-reference`)
      .send({})
      .expect(401);

    // Funcionário sem store_ingredients.manage não pode importar.
    await api()
      .post(`/api/stores/${storeAId}/catalog/ingredients/import-reference`)
      .set(auth(employee.token))
      .send({ slugs: ['acai-cremoso'] })
      .expect(403);
    const employeeDenied = await latestAudit({
      actor_user_id: employee.id,
      action: 'security.store_access_denied',
    });
    expect(employeeDenied?.result).toBe('denied');
    expect(employeeDenied?.reason).toBe('missing_store_permission');
    expect((employeeDenied?.metadata as Record<string, unknown>)?.requiredPermission).toBe(
      'store_ingredients.manage',
    );

    // Lojista de outra loja não acessa a importação da Loja A.
    await api()
      .post(`/api/stores/${storeAId}/catalog/ingredients/import-reference`)
      .set(auth(ownerB.token))
      .send({})
      .expect(403);
    const otherStoreDenied = await latestAudit({
      actor_user_id: ownerB.id,
      action: 'security.store_access_denied',
      store_id: storeAId,
    });
    expect(otherStoreDenied?.reason).toBe('not_linked_to_store');

    await api()
      .post(`/api/stores/${storeAId}/catalog/ingredients/import-reference`)
      .set(auth(ownerA.token))
      .send({ slugs: ['nao-existe'] })
      .expect(400);

    const partial = await api()
      .post(`/api/stores/${storeAId}/catalog/ingredients/import-reference`)
      .set(auth(ownerA.token))
      .send({ slugs: ['acai-cremoso', 'oreo-tradicional'] })
      .expect(200);
    expect(partial.body).toEqual({
      requested: 2,
      createdIngredients: 2,
      skippedIngredients: 0,
      createdVariants: 3,
    });

    const importedAcai = await prisma.ingredients.findFirstOrThrow({
      where: { store_id: storeAId, slug: 'acai-cremoso', deleted_at: null },
      include: { ingredient_variants: true },
    });
    acaiCremosoId = importedAcai.id;
    expect(importedAcai.is_active).toBe(false);
    expect(importedAcai.is_available).toBe(false);
    expect(importedAcai.allergens).toEqual([]);
    expect(importedAcai.ingredient_variants).toHaveLength(0);

    const importedOreo = await prisma.ingredients.findFirstOrThrow({
      where: { store_id: storeAId, slug: 'oreo-tradicional', deleted_at: null },
      include: { ingredient_variants: true },
    });
    expect(importedOreo.ingredient_variants).toHaveLength(3);
    for (const variant of importedOreo.ingredient_variants) {
      expect(variant.is_active).toBe(false);
      expect(variant.is_available).toBe(false);
      expect(Number(variant.price_delta_cents)).toBe(0);
      expect(variant.texture_file).toContain('oreo_tradicional_');
    }

    // Configuração feita pela loja não pode ser sobrescrita pela importação.
    const configured = await api()
      .patch(`/api/stores/${storeAId}/catalog/ingredients/${acaiCremosoId}`)
      .set(auth(ownerA.token))
      .send({
        name: 'Açaí Cremoso da Loja',
        description: 'Ficha técnica conferida pela loja.',
        allergens: ['Leite', 'leite'],
        isActive: true,
        isAvailable: true,
      })
      .expect(200);
    expect(configured.body.name).toBe('Açaí Cremoso da Loja');
    expect(configured.body.allergens).toEqual(['Leite']);

    const repeated = await api()
      .post(`/api/stores/${storeAId}/catalog/ingredients/import-reference`)
      .set(auth(ownerA.token))
      .send({ slugs: ['acai-cremoso'] })
      .expect(200);
    expect(repeated.body).toEqual({
      requested: 1,
      createdIngredients: 0,
      skippedIngredients: 1,
      createdVariants: 0,
    });

    const full = await api()
      .post(`/api/stores/${storeAId}/catalog/ingredients/import-reference`)
      .set(auth(ownerA.token))
      .send({})
      .expect(200);
    expect(full.body).toEqual({
      requested: 143,
      createdIngredients: 141,
      skippedIngredients: 2,
      createdVariants: 210,
    });

    const storeAIngredients = await prisma.ingredients.count({
      where: { store_id: storeAId, deleted_at: null },
    });
    const storeAVariants = await prisma.ingredient_variants.count({
      where: { store_id: storeAId },
    });
    const storeBIngredients = await prisma.ingredients.count({ where: { store_id: storeBId } });
    expect(storeAIngredients).toBe(143);
    expect(storeAVariants).toBe(213);
    expect(storeBIngredients).toBe(0);

    const preserved = await prisma.ingredients.findUniqueOrThrow({ where: { id: acaiCremosoId } });
    expect(preserved.name).toBe('Açaí Cremoso da Loja');
    expect(preserved.allergens).toEqual(['Leite']);
    expect(preserved.is_active).toBe(true);
    expect(preserved.is_available).toBe(true);

    const importAudit = await latestAudit({
      actor_user_id: ownerA.id,
      action: 'store.ingredients_reference_imported',
      store_id: storeAId,
    });
    expect(importAudit?.result).toBe('success');
    expect((importAudit?.metadata as Record<string, unknown>)?.createdIngredients).toBe(141);
  });

  test('3. ingredientes da loja aceitam alergênicos da ficha técnica, disponibilidade e exclusão lógica com auditoria', async () => {
    const created = await api()
      .post(`/api/stores/${storeAId}/catalog/ingredients`)
      .set(auth(ownerA.token))
      .send({
        name: 'Banana Orgânica',
        slug: 'banana-organica',
        categoryId: ingredientCategoryBySlug.frutas,
        description: 'Banana prata em rodelas.',
        imageUrl: 'https://exemplo.test/banana.png',
        allergens: ['Glúten', 'glúten', 'Leite'],
        isActive: true,
        isAvailable: true,
        sortOrder: 10,
      })
      .expect(201);
    bananaId = created.body.id;
    expect(created.body).toMatchObject({
      storeId: storeAId,
      name: 'Banana Orgânica',
      slug: 'banana-organica',
      allergens: ['Glúten', 'Leite'],
      isActive: true,
      isAvailable: true,
      sortOrder: 10,
    });
    expect(created.body.category).toMatchObject({
      slug: 'frutas',
      name: 'Frutas',
    });
    expect(created.body.variants).toEqual([]);

    await api()
      .post(`/api/stores/${storeAId}/catalog/ingredients`)
      .set(auth(ownerA.token))
      .send({ name: 'Banana Duplicada', slug: 'banana-organica', categoryId: ingredientCategoryBySlug.frutas })
      .expect(409);
    await api()
      .post(`/api/stores/${storeAId}/catalog/ingredients`)
      .set(auth(ownerA.token))
      .send({
        name: 'Categoria inexistente',
        slug: 'categoria-inexistente',
        categoryId: '00000000-0000-4000-8000-000000000000',
      })
      .expect(400);
    await api()
      .post(`/api/stores/${storeAId}/catalog/ingredients`)
      .set(auth(ownerA.token))
      .send({
        name: 'Imagem inválida',
        slug: 'imagem-invalida',
        categoryId: ingredientCategoryBySlug.frutas,
        imageUrl: 'ftp://exemplo.test/imagem.png',
      })
      .expect(400);
    await api()
      .post(`/api/stores/${storeAId}/catalog/ingredients`)
      .set(auth(employee.token))
      .send({ name: 'Sem permissão', slug: 'sem-permissao', categoryId: ingredientCategoryBySlug.frutas })
      .expect(403);

    const list = await api()
      .get(`/api/stores/${storeAId}/catalog/ingredients`)
      .set(auth(employee.token))
      .expect(200);
    expect(list.body.items).toHaveLength(144);
    expect(list.body.items.map((item: any) => item.slug)).toEqual(
      expect.arrayContaining(['banana-organica', 'acai-cremoso', 'oreo-tradicional']),
    );

    const detail = await api()
      .get(`/api/stores/${storeAId}/catalog/ingredients/${bananaId}`)
      .set(auth(employee.token))
      .expect(200);
    expect(detail.body.name).toBe('Banana Orgânica');

    const updated = await api()
      .patch(`/api/stores/${storeAId}/catalog/ingredients/${bananaId}`)
      .set(auth(ownerA.token))
      .send({
        name: 'Banana Prata',
        description: 'Frutas frescas.',
        allergens: ['Glúten', 'Leite', 'Leite'],
        isAvailable: false,
        sortOrder: 5,
      })
      .expect(200);
    expect(updated.body).toMatchObject({
      name: 'Banana Prata',
      description: 'Frutas frescas.',
      allergens: ['Glúten', 'Leite'],
      isAvailable: false,
      sortOrder: 5,
    });
    const updateAudit = await latestAudit({
      actor_user_id: ownerA.id,
      action: 'store.ingredient_updated',
      entity_id: bananaId,
    });
    expect(updateAudit?.result).toBe('success');

    const availability = await api()
      .patch(`/api/stores/${storeAId}/catalog/ingredients/${bananaId}/availability`)
      .set(auth(ownerA.token))
      .send({ isAvailable: true })
      .expect(200);
    expect(availability.body.isAvailable).toBe(true);
    const availabilityAudit = await latestAudit({
      actor_user_id: ownerA.id,
      action: 'store.ingredient_availability_updated',
      entity_id: bananaId,
    });
    expect(availabilityAudit?.result).toBe('success');

    const granola = await api()
      .post(`/api/stores/${storeAId}/catalog/ingredients`)
      .set(auth(ownerA.token))
      .send({
        name: 'Granola Artesanal',
        slug: 'granola-artesanal',
        categoryId: ingredientCategoryBySlug.complementos,
      })
      .expect(201);
    const granolaId = granola.body.id as string;
    const deleted = await api()
      .delete(`/api/stores/${storeAId}/catalog/ingredients/${granolaId}`)
      .set(auth(ownerA.token))
      .expect(200);
    expect(deleted.body).toEqual({ id: granolaId, deleted: true });

    const afterDelete = await api()
      .get(`/api/stores/${storeAId}/catalog/ingredients/${granolaId}`)
      .set(auth(employee.token))
      .expect(404);
    expect(afterDelete.body.statusCode).toBe(404);
    const granolaRow = await prisma.ingredients.findUniqueOrThrow({ where: { id: granolaId } });
    expect(granolaRow.deleted_at).not.toBeNull();
    expect(granolaRow.is_active).toBe(false);
    expect(granolaRow.is_available).toBe(false);
    const deleteAudit = await latestAudit({
      actor_user_id: ownerA.id,
      action: 'store.ingredient_deleted',
      entity_id: granolaId,
    });
    expect(deleteAudit?.result).toBe('success');
  });

  test('4. variantes de ingredientes têm chave, preço adicional, textura, disponibilidade e unicidade por ingrediente', async () => {
    const created = await api()
      .post(`/api/stores/${storeAId}/catalog/ingredients/${bananaId}/variants`)
      .set(auth(ownerA.token))
      .send({
        variantKey: 'inteira',
        name: 'Banana Inteira',
        priceDeltaCents: 150,
        textureFile: 'frutas/variantes/banana_inteira.png',
        sortOrder: 10,
      })
      .expect(201);
    bananaVariantId = created.body.id;
    expect(created.body).toMatchObject({
      storeId: storeAId,
      ingredientId: bananaId,
      variantKey: 'inteira',
      name: 'Banana Inteira',
      priceDeltaCents: 150,
      textureFile: 'frutas/variantes/banana_inteira.png',
      isActive: true,
      isAvailable: true,
      sortOrder: 10,
    });

    const second = await api()
      .post(`/api/stores/${storeAId}/catalog/ingredients/${bananaId}/variants`)
      .set(auth(ownerA.token))
      .send({ variantKey: 'rodela', name: 'Banana em Rodelas', priceDeltaCents: 0, sortOrder: 20 })
      .expect(201);
    secondVariantId = second.body.id;
    expect(second.body.priceDeltaCents).toBe(0);

    await api()
      .post(`/api/stores/${storeAId}/catalog/ingredients/${bananaId}/variants`)
      .set(auth(ownerA.token))
      .send({ variantKey: 'inteira', name: 'Outra Banana' })
      .expect(409);
    await api()
      .post(`/api/stores/${storeAId}/catalog/ingredients/${bananaId}/variants`)
      .set(auth(ownerA.token))
      .send({ variantKey: 'outra', name: 'Banana Inteira' })
      .expect(409);
    await api()
      .post(`/api/stores/${storeAId}/catalog/ingredients/${bananaId}/variants`)
      .set(auth(ownerA.token))
      .send({ variantKey: 'Inteira', name: 'Chave Maiúscula' })
      .expect(400);
    await api()
      .post(`/api/stores/${storeAId}/catalog/ingredients/${bananaId}/variants`)
      .set(auth(ownerA.token))
      .send({ variantKey: 'negativa', name: 'Preço Negativo', priceDeltaCents: -1 })
      .expect(400);
    await api()
      .post(`/api/stores/${storeAId}/catalog/ingredients/${bananaId}/variants`)
      .set(auth(employee.token))
      .send({ variantKey: 'sem-permissao', name: 'Sem Permissão' })
      .expect(403);

    const updated = await api()
      .patch(`/api/stores/${storeAId}/catalog/ingredients/${bananaId}/variants/${bananaVariantId}`)
      .set(auth(ownerA.token))
      .send({ priceDeltaCents: 200, sortOrder: 5, textureFile: 'frutas/banana_inteira_v2.png' })
      .expect(200);
    expect(updated.body).toMatchObject({
      priceDeltaCents: 200,
      sortOrder: 5,
      textureFile: 'frutas/banana_inteira_v2.png',
    });

    const unavailable = await api()
      .patch(`/api/stores/${storeAId}/catalog/ingredients/${bananaId}/variants/${bananaVariantId}`)
      .set(auth(ownerA.token))
      .send({ isAvailable: false })
      .expect(200);
    expect(unavailable.body.isAvailable).toBe(false);
    const available = await api()
      .patch(`/api/stores/${storeAId}/catalog/ingredients/${bananaId}/variants/${bananaVariantId}`)
      .set(auth(ownerA.token))
      .send({ isAvailable: true })
      .expect(200);
    expect(available.body.isAvailable).toBe(true);

    const deleted = await api()
      .delete(`/api/stores/${storeAId}/catalog/ingredients/${bananaId}/variants/${secondVariantId}`)
      .set(auth(ownerA.token))
      .expect(200);
    expect(deleted.body).toEqual({ id: secondVariantId, deleted: true });
    await expect(
      prisma.ingredient_variants.findUnique({ where: { id: secondVariantId } }),
    ).resolves.toBeNull();

    const ingredient = await api()
      .get(`/api/stores/${storeAId}/catalog/ingredients/${bananaId}`)
      .set(auth(employee.token))
      .expect(200);
    expect(ingredient.body.variants.map((variant: any) => variant.id)).toEqual([bananaVariantId]);

    const auditActions = await prisma.audit_logs.findMany({
      where: {
        actor_user_id: ownerA.id,
        entity_id: { in: [bananaVariantId, secondVariantId] },
      },
      select: { action: true },
      distinct: ['action'],
    });
    expect(auditActions.map((item) => item.action)).toEqual(
      expect.arrayContaining([
        'store.ingredient_variant_created',
        'store.ingredient_variant_updated',
        'store.ingredient_variant_deleted',
      ]),
    );
  });

  test('5. categorias e produtos da loja respeitam regras de tipo, isolamento e disponibilidade', async () => {
    const category = await api()
      .post(`/api/stores/${storeAId}/catalog/categories`)
      .set(auth(ownerA.token))
      .send({
        name: 'Açaís',
        slug: 'acais',
        description: 'Açaís e vitaminas da loja.',
        sortOrder: 10,
      })
      .expect(201);
    categoryAId = category.body.id;
    expect(category.body).toMatchObject({
      storeId: storeAId,
      name: 'Açaís',
      slug: 'acais',
      isActive: true,
      sortOrder: 10,
    });

    await api()
      .post(`/api/stores/${storeAId}/catalog/categories`)
      .set(auth(ownerA.token))
      .send({ name: 'Slug Inválido', slug: 'Acais' })
      .expect(400);
    await api()
      .post(`/api/stores/${storeAId}/catalog/categories`)
      .set(auth(ownerA.token))
      .send({ name: 'Campo Extra', slug: 'campo-extra', desconhecido: true })
      .expect(400);
    await api()
      .post(`/api/stores/${storeAId}/catalog/categories`)
      .set(auth(employee.token))
      .send({ name: 'Sem Permissão', slug: 'sem-permissao' })
      .expect(403);

    const list = await api()
      .get(`/api/stores/${storeAId}/catalog/categories`)
      .set(auth(employee.token))
      .expect(200);
    expect(list.body.items.map((item: any) => item.id)).toContain(categoryAId);

    const updatedCategory = await api()
      .patch(`/api/stores/${storeAId}/catalog/categories/${categoryAId}`)
      .set(auth(ownerA.token))
      .send({ name: 'Açaís e bases', description: 'Bases e vitaminas.', sortOrder: 5 })
      .expect(200);
    expect(updatedCategory.body).toMatchObject({
      name: 'Açaís e bases',
      description: 'Bases e vitaminas.',
      sortOrder: 5,
    });

    const tempCategory = await api()
      .post(`/api/stores/${storeAId}/catalog/categories`)
      .set(auth(ownerA.token))
      .send({ name: 'Temporária', slug: 'temporaria' })
      .expect(201);
    categoryTempId = tempCategory.body.id;
    const deletedCategory = await api()
      .delete(`/api/stores/${storeAId}/catalog/categories/${categoryTempId}`)
      .set(auth(ownerA.token))
      .expect(200);
    expect(deletedCategory.body).toEqual({ id: categoryTempId, deleted: true });
    await api()
      .get(`/api/stores/${storeAId}/catalog/categories/${categoryTempId}`)
      .set(auth(employee.token))
      .expect(404);

    const productA = await api()
      .post(`/api/stores/${storeAId}/products`)
      .set(auth(ownerA.token))
      .send({
        name: 'Açaí Tradicional',
        slug: 'acai-tradicional',
        description: 'Açaí cremoso batido na hora.',
        categoryId: categoryAId,
        productKind: 'acai_tradicional',
        basePriceCents: 2500,
        requiresCustomizer: true,
        sortOrder: 1,
      })
      .expect(201);
    productAId = productA.body.id;
    expect(productA.body).toMatchObject({
      storeId: storeAId,
      categoryId: categoryAId,
      productKind: 'acai_tradicional',
      strawPolicy: 'never',
      mixStyle: 'layered',
      basePriceCents: 2500,
      requiresCustomizer: true,
      isActive: true,
      isAvailable: true,
      sortOrder: 1,
    });
    await api()
      .post(`/api/stores/${storeAId}/products`)
      .set(auth(ownerA.token))
      .send({ name: 'Açaí Duplicado', slug: 'acai-tradicional' })
      .expect(409);

    const vitamina = await api()
      .post(`/api/stores/${storeAId}/products`)
      .set(auth(ownerA.token))
      .send({
        name: 'Vitamina de Banana',
        slug: 'vitamina-de-banana',
        categoryId: categoryAId,
        productKind: 'vitamina',
        basePriceCents: 1800,
        requiresCustomizer: true,
        sortOrder: 2,
      })
      .expect(201);
    productVitaminaId = vitamina.body.id;
    expect(vitamina.body).toMatchObject({
      productKind: 'vitamina',
      strawPolicy: 'required',
      mixStyle: 'homogeneous',
    });

    const changedToOther = await api()
      .patch(`/api/stores/${storeAId}/products/${productVitaminaId}`)
      .set(auth(ownerA.token))
      .send({ productKind: 'other' })
      .expect(200);
    expect(changedToOther.body).toMatchObject({
      productKind: 'other',
      strawPolicy: 'never',
      mixStyle: 'not_applicable',
    });
    const changedBack = await api()
      .patch(`/api/stores/${storeAId}/products/${productVitaminaId}`)
      .set(auth(ownerA.token))
      .send({ productKind: 'vitamina', requiresCustomizer: false, sortOrder: 2 })
      .expect(200);
    expect(changedBack.body).toMatchObject({
      productKind: 'vitamina',
      strawPolicy: 'required',
      mixStyle: 'homogeneous',
      requiresCustomizer: false,
    });

    const hidden = await api()
      .post(`/api/stores/${storeAId}/products`)
      .set(auth(ownerA.token))
      .send({
        name: 'Açaí Indisponível',
        slug: 'acai-indisponivel',
        categoryId: categoryAId,
        productKind: 'acai_tradicional',
        basePriceCents: 2000,
        isAvailable: false,
        sortOrder: 3,
      })
      .expect(201);
    productHiddenId = hidden.body.id;

    const inactiveCategory = await api()
      .post(`/api/stores/${storeAId}/catalog/categories`)
      .set(auth(ownerA.token))
      .send({ name: 'Promoções', slug: 'promocoes', isActive: false, sortOrder: 90 })
      .expect(201);
    categoryInactiveId = inactiveCategory.body.id;

    const inactiveCategoryProduct = await api()
      .post(`/api/stores/${storeAId}/products`)
      .set(auth(ownerA.token))
      .send({
        name: 'Açaí Promocional',
        slug: 'acai-promocional',
        categoryId: categoryInactiveId,
        productKind: 'acai_tradicional',
        basePriceCents: 1900,
        sortOrder: 4,
      })
      .expect(201);
    productInactiveCategoryId = inactiveCategoryProduct.body.id;

    const inactiveProduct = await api()
      .post(`/api/stores/${storeAId}/products`)
      .set(auth(ownerA.token))
      .send({
        name: 'Açaí Inativo',
        slug: 'acai-inativo',
        categoryId: categoryAId,
        productKind: 'acai_tradicional',
        basePriceCents: 1950,
        isActive: false,
        sortOrder: 5,
      })
      .expect(201);
    productInactiveId = inactiveProduct.body.id;

    const productB = await api()
      .post(`/api/stores/${storeBId}/products`)
      .set(auth(ownerB.token))
      .send({
        name: 'Açaí da Loja B',
        slug: 'acai-loja-b',
        productKind: 'acai_tradicional',
        basePriceCents: 3000,
      })
      .expect(201);
    productBId = productB.body.id;

    // Produto de outra loja via URL da Loja A parece inexistente e gera auditoria.
    await api()
      .get(`/api/stores/${storeAId}/products/${productBId}/sizes`)
      .set(auth(ownerA.token))
      .expect(404);
    const crossLog = await latestAudit({
      actor_user_id: ownerA.id,
      action: 'security.cross_store_access_denied',
      store_id: storeAId,
    });
    expect(crossLog?.result).toBe('denied');
    expect(crossLog?.reason).toBe('resource_store_mismatch');
    expect((crossLog?.metadata as Record<string, unknown>)?.resourceStoreId).toBe(storeBId);
  });

  test('6. tamanhos do produto guardam preços em centavos, default único, disponibilidade e bloqueiam duplicidade', async () => {
    const size300 = await api()
      .post(`/api/stores/${storeAId}/products/${productAId}/sizes`)
      .set(auth(ownerA.token))
      .send({
        name: '300 ml',
        volumeMl: 300,
        priceCents: 2000,
        compareAtPriceCents: 2500,
        isDefault: true,
        sortOrder: 10,
      })
      .expect(201);
    size300Id = size300.body.id;
    expect(size300.body).toMatchObject({
      storeId: storeAId,
      productId: productAId,
      name: '300 ml',
      volumeMl: 300,
      priceCents: 2000,
      compareAtPriceCents: 2500,
      isDefault: true,
      isActive: true,
    });

    const size500 = await api()
      .post(`/api/stores/${storeAId}/products/${productAId}/sizes`)
      .set(auth(ownerA.token))
      .send({ name: '500 ml', volumeMl: 500, priceCents: 2500, isDefault: true, sortOrder: 20 })
      .expect(201);
    size500Id = size500.body.id;

    const listAfterDefault = await api()
      .get(`/api/stores/${storeAId}/products/${productAId}/sizes`)
      .set(auth(employee.token))
      .expect(200);
    const stored300 = listAfterDefault.body.items.find((size: any) => size.id === size300Id);
    const stored500 = listAfterDefault.body.items.find((size: any) => size.id === size500Id);
    expect(stored300.isDefault).toBe(false);
    expect(stored500.isDefault).toBe(true);

    await api()
      .post(`/api/stores/${storeAId}/products/${productAId}/sizes`)
      .set(auth(ownerA.token))
      .send({ name: '500 ml', volumeMl: 500, priceCents: 2600 })
      .expect(409);
    await api()
      .post(`/api/stores/${storeAId}/products/${productAId}/sizes`)
      .set(auth(ownerA.token))
      .send({ name: 'Inválido', volumeMl: 0, priceCents: 1000 })
      .expect(400);
    await api()
      .post(`/api/stores/${storeAId}/products/${productAId}/sizes`)
      .set(auth(ownerA.token))
      .send({ name: 'Negativo', volumeMl: 500, priceCents: -100 })
      .expect(400);
    await api()
      .post(`/api/stores/${storeAId}/products/${productAId}/sizes`)
      .set(auth(employee.token))
      .send({ name: 'Sem Permissão', volumeMl: 600, priceCents: 1000 })
      .expect(403);

    const size700 = await api()
      .post(`/api/stores/${storeAId}/products/${productAId}/sizes`)
      .set(auth(ownerA.token))
      .send({ name: '700 ml', volumeMl: 700, priceCents: 3200, sortOrder: 30 })
      .expect(201);
    size700Id = size700.body.id;

    const tempSize = await api()
      .post(`/api/stores/${storeAId}/products/${productAId}/sizes`)
      .set(auth(ownerA.token))
      .send({ name: '400 ml', volumeMl: 400, priceCents: 2200, sortOrder: 15 })
      .expect(201);
    tempSizeId = tempSize.body.id;

    const updated300 = await api()
      .patch(`/api/stores/${storeAId}/products/${productAId}/sizes/${size300Id}`)
      .set(auth(ownerA.token))
      .send({ priceCents: 2100, compareAtPriceCents: null, sortOrder: 5 })
      .expect(200);
    expect(updated300.body).toMatchObject({
      priceCents: 2100,
      compareAtPriceCents: null,
      sortOrder: 5,
    });

    // Disponibilidade do tamanho exige permissão própria.
    await api()
      .patch(`/api/stores/${storeAId}/products/${productAId}/sizes/${size700Id}/availability`)
      .set(auth(employee.token))
      .send({ isActive: false })
      .expect(403);
    const unavailable700 = await api()
      .patch(`/api/stores/${storeAId}/products/${productAId}/sizes/${size700Id}/availability`)
      .set(auth(ownerA.token))
      .send({ isActive: false })
      .expect(200);
    expect(unavailable700.body.isActive).toBe(false);

    const deleted = await api()
      .delete(`/api/stores/${storeAId}/products/${productAId}/sizes/${tempSizeId}`)
      .set(auth(ownerA.token))
      .expect(200);
    expect(deleted.body).toEqual({ id: tempSizeId, deleted: true });
    await expect(prisma.product_sizes.findUnique({ where: { id: tempSizeId } })).resolves.toBeNull();

    const vitaminaSize = await api()
      .post(`/api/stores/${storeAId}/products/${productVitaminaId}/sizes`)
      .set(auth(ownerA.token))
      .send({ name: '300 ml', volumeMl: 300, priceCents: 1500, isDefault: true })
      .expect(201);
    sizeVitaminaId = vitaminaSize.body.id;

    const auditActions = await prisma.audit_logs.findMany({
      where: {
        store_id: storeAId,
        entity_id: { in: [size300Id, size500Id, size700Id, tempSizeId] },
      },
      select: { action: true },
      distinct: ['action'],
    });
    expect(auditActions.map((item) => item.action)).toEqual(
      expect.arrayContaining([
        'store.product_size_created',
        'store.product_size_updated',
        'store.product_size_availability_updated',
        'store.product_size_deleted',
      ]),
    );
  });

  test('7. variações do produto têm preço adicional próprio, status e exclusão auditada', async () => {
    const created = await api()
      .post(`/api/stores/${storeAId}/products/${productAId}/variants`)
      .set(auth(ownerA.token))
      .send({
        name: 'Com leite condensado',
        sku: 'ACAI-LEITE',
        priceDeltaCents: 300,
        sortOrder: 10,
      })
      .expect(201);
    productVariantId = created.body.id;
    expect(created.body).toMatchObject({
      storeId: storeAId,
      productId: productAId,
      name: 'Com leite condensado',
      sku: 'ACAI-LEITE',
      priceDeltaCents: 300,
      isActive: true,
      sortOrder: 10,
    });

    await api()
      .post(`/api/stores/${storeAId}/products/${productAId}/variants`)
      .set(auth(ownerA.token))
      .send({ name: 'Com leite condensado' })
      .expect(409);
    await api()
      .post(`/api/stores/${storeAId}/products/${productAId}/variants`)
      .set(auth(employee.token))
      .send({ name: 'Sem Permissão' })
      .expect(403);

    const second = await api()
      .post(`/api/stores/${storeAId}/products/${productAId}/variants`)
      .set(auth(ownerA.token))
      .send({ name: 'Sem lactose', sku: 'ACAI-ZERO', priceDeltaCents: 200, sortOrder: 20 })
      .expect(201);
    secondProductVariantId = second.body.id;

    const inactive = await api()
      .post(`/api/stores/${storeAId}/products/${productAId}/variants`)
      .set(auth(ownerA.token))
      .send({ name: 'Variação inativa', priceDeltaCents: 100, isActive: false, sortOrder: 30 })
      .expect(201);
    inactiveProductVariantId = inactive.body.id;
    expect(inactive.body.isActive).toBe(false);

    const updated = await api()
      .patch(`/api/stores/${storeAId}/products/${productAId}/variants/${productVariantId}`)
      .set(auth(ownerA.token))
      .send({ priceDeltaCents: 350, sku: 'ACAI-LEITE-2', sortOrder: 5 })
      .expect(200);
    expect(updated.body).toMatchObject({
      priceDeltaCents: 350,
      sku: 'ACAI-LEITE-2',
      sortOrder: 5,
    });

    const deleted = await api()
      .delete(`/api/stores/${storeAId}/products/${productAId}/variants/${secondProductVariantId}`)
      .set(auth(ownerA.token))
      .expect(200);
    expect(deleted.body).toEqual({ id: secondProductVariantId, deleted: true });

    const list = await api()
      .get(`/api/stores/${storeAId}/products/${productAId}/variants`)
      .set(auth(employee.token))
      .expect(200);
    expect(list.body.items.map((item: any) => item.id)).toEqual([
      productVariantId,
      inactiveProductVariantId,
    ]);

    const auditActions = await prisma.audit_logs.findMany({
      where: {
        store_id: storeAId,
        entity_id: { in: [productVariantId, secondProductVariantId] },
      },
      select: { action: true },
      distinct: ['action'],
    });
    expect(auditActions.map((item) => item.action)).toEqual(
      expect.arrayContaining([
        'store.product_variant_created',
        'store.product_variant_updated',
        'store.product_variant_deleted',
      ]),
    );
  });

  test('8. ingredientes vinculados ao produto têm preço extra, quantidade máxima, variantes e isolamento entre lojas', async () => {
    const ingredientB = await api()
      .post(`/api/stores/${storeBId}/catalog/ingredients`)
      .set(auth(ownerB.token))
      .send({
        name: 'Morango',
        slug: 'morango',
        categoryId: ingredientCategoryBySlug.frutas,
        allergens: [],
      })
      .expect(201);
    ingredientBId = ingredientB.body.id;

    const variantB = await api()
      .post(`/api/stores/${storeBId}/catalog/ingredients/${ingredientBId}/variants`)
      .set(auth(ownerB.token))
      .send({ variantKey: 'inteira', name: 'Morango Inteiro' })
      .expect(201);
    variantBId = variantB.body.id;

    // Ingrediente e variante de outra loja não podem ser acessados pela URL da Loja A.
    await api()
      .get(`/api/stores/${storeAId}/catalog/ingredients/${ingredientBId}`)
      .set(auth(ownerA.token))
      .expect(404);
    const ingredientCrossLog = await latestAudit({
      actor_user_id: ownerA.id,
      action: 'security.cross_store_access_denied',
      store_id: storeAId,
    });
    expect(ingredientCrossLog?.result).toBe('denied');
    expect((ingredientCrossLog?.metadata as Record<string, unknown>)?.resourceStoreId).toBe(storeBId);

    await api()
      .patch(
        `/api/stores/${storeAId}/catalog/ingredients/${bananaId}/variants/${variantBId}`,
      )
      .set(auth(ownerA.token))
      .send({ name: 'Tentativa cruzada' })
      .expect(404);
    const variantCrossLog = await latestAudit({
      actor_user_id: ownerA.id,
      action: 'security.cross_store_access_denied',
      store_id: storeAId,
    });
    expect(variantCrossLog?.result).toBe('denied');
    expect((variantCrossLog?.metadata as Record<string, unknown>)?.resourceStoreId).toBe(storeBId);

    // Vínculo com ingrediente de outra loja é rejeitado.
    await api()
      .post(`/api/stores/${storeAId}/products/${productAId}/ingredients`)
      .set(auth(ownerA.token))
      .send({ ingredientId: ingredientBId })
      .expect(400);

    const link = await api()
      .post(`/api/stores/${storeAId}/products/${productAId}/ingredients`)
      .set(auth(ownerA.token))
      .send({
        ingredientId: bananaId,
        isDefault: true,
        isAvailable: true,
        extraPriceCents: 250,
        maxQuantity: 3,
        sortOrder: 10,
      })
      .expect(201);
    linkBananaId = link.body.id;
    expect(link.body).toMatchObject({
      storeId: storeAId,
      productId: productAId,
      ingredientId: bananaId,
      isDefault: true,
      isAvailable: true,
      extraPriceCents: 250,
      maxQuantity: 3,
      sortOrder: 10,
    });
    expect(link.body.ingredient).toMatchObject({
      id: bananaId,
      name: 'Banana Prata',
      allergens: ['Glúten', 'Leite'],
    });
    expect(link.body.ingredient.variants.map((variant: any) => variant.id)).toEqual([
      bananaVariantId,
    ]);

    await api()
      .post(`/api/stores/${storeAId}/products/${productAId}/ingredients`)
      .set(auth(ownerA.token))
      .send({ ingredientId: bananaId })
      .expect(409);
    await api()
      .post(`/api/stores/${storeAId}/products/${productAId}/ingredients`)
      .set(auth(employee.token))
      .send({ ingredientId: acaiCremosoId })
      .expect(403);

    const updatedLink = await api()
      .patch(`/api/stores/${storeAId}/products/${productAId}/ingredients/${linkBananaId}`)
      .set(auth(ownerA.token))
      .send({ extraPriceCents: 300, maxQuantity: 2, sortOrder: 5 })
      .expect(200);
    expect(updatedLink.body).toMatchObject({
      extraPriceCents: 300,
      maxQuantity: 2,
      sortOrder: 5,
    });

    const removable = await api()
      .post(`/api/stores/${storeAId}/products/${productAId}/ingredients`)
      .set(auth(ownerA.token))
      .send({ ingredientId: acaiCremosoId, extraPriceCents: 400, maxQuantity: 2, sortOrder: 20 })
      .expect(201);
    const removed = await api()
      .delete(`/api/stores/${storeAId}/products/${productAId}/ingredients/${removable.body.id}`)
      .set(auth(ownerA.token))
      .expect(200);
    expect(removed.body).toEqual({ id: removable.body.id, removed: true });

    // Vínculo indisponível não deve aparecer no catálogo público (verificado no teste 11).
    const inactiveLink = await api()
      .post(`/api/stores/${storeAId}/products/${productAId}/ingredients`)
      .set(auth(ownerA.token))
      .send({ ingredientId: acaiCremosoId, isAvailable: false, sortOrder: 30 })
      .expect(201);
    linkAcaiInactiveId = inactiveLink.body.id;

    const list = await api()
      .get(`/api/stores/${storeAId}/products/${productAId}/ingredients`)
      .set(auth(employee.token))
      .expect(200);
    expect(list.body.items.map((item: any) => item.id)).toEqual([
      linkBananaId,
      linkAcaiInactiveId,
    ]);

    const auditActions = await prisma.audit_logs.findMany({
      where: {
        store_id: storeAId,
        action: {
          in: [
            'store.product_ingredient_added',
            'store.product_ingredient_updated',
            'store.product_ingredient_removed',
          ],
        },
      },
      select: { action: true },
      distinct: ['action'],
    });
    expect(auditActions.map((item) => item.action)).toEqual(
      expect.arrayContaining([
        'store.product_ingredient_added',
        'store.product_ingredient_updated',
        'store.product_ingredient_removed',
      ]),
    );
  });

  test('9. etapas, grupos e opções de personalização validam regras de seleção, quantidade e ingredientes', async () => {
    const step = await api()
      .post(`/api/stores/${storeAId}/catalog/customization-steps`)
      .set(auth(ownerA.token))
      .send({ name: 'Monte seu açaí', description: 'Escolha os complementos.', sortOrder: 1 })
      .expect(201);
    stepId = step.body.id;
    expect(step.body).toMatchObject({
      storeId: storeAId,
      name: 'Monte seu açaí',
      description: 'Escolha os complementos.',
      sortOrder: 1,
      isActive: true,
    });

    await api()
      .post(`/api/stores/${storeAId}/catalog/customization-steps`)
      .set(auth(ownerA.token))
      .send({ name: 'Monte seu açaí' })
      .expect(409);
    await api()
      .post(`/api/stores/${storeAId}/catalog/customization-steps`)
      .set(auth(ownerA.token))
      .send({ name: '' })
      .expect(400);
    await api()
      .post(`/api/stores/${storeAId}/catalog/customization-steps`)
      .set(auth(employee.token))
      .send({ name: 'Sem Permissão' })
      .expect(403);

    const steps = await api()
      .get(`/api/stores/${storeAId}/catalog/customization-steps`)
      .set(auth(employee.token))
      .expect(200);
    expect(steps.body.items.map((item: any) => item.id)).toContain(stepId);

    const updatedStep = await api()
      .patch(`/api/stores/${storeAId}/catalog/customization-steps/${stepId}`)
      .set(auth(ownerA.token))
      .send({ description: 'Monte do seu jeito.', sortOrder: 2 })
      .expect(200);
    expect(updatedStep.body).toMatchObject({
      description: 'Monte do seu jeito.',
      sortOrder: 2,
    });

    const tempStep = await api()
      .post(`/api/stores/${storeAId}/catalog/customization-steps`)
      .set(auth(ownerA.token))
      .send({ name: 'Etapa temporária' })
      .expect(201);
    tempStepId = tempStep.body.id;
    await api()
      .delete(`/api/stores/${storeAId}/catalog/customization-steps/${tempStepId}`)
      .set(auth(ownerA.token))
      .expect(200);

    const invalidGroupCases = [
      {
        body: {
          stepId: '00000000-0000-4000-8000-000000000000',
          name: 'Etapa externa',
          slug: 'etapa-externa',
        },
      },
      {
        body: {
          stepId,
          name: 'Obrigatório sem mínimo',
          slug: 'obrigatorio-sem-minimo',
          selectionType: 'multiple',
          minSelections: 0,
          isRequired: true,
        },
      },
      {
        body: {
          stepId,
          name: 'Único com máximo dois',
          slug: 'unico-maximo-dois',
          selectionType: 'single',
          minSelections: 0,
          maxSelections: 2,
        },
      },
      {
        body: {
          stepId,
          name: 'Mínimo maior que máximo',
          slug: 'minimo-maior-maximo',
          selectionType: 'multiple',
          minSelections: 3,
          maxSelections: 2,
        },
      },
      {
        body: {
          stepId,
          name: 'Quantidade desabilitada',
          slug: 'quantidade-desabilitada',
          selectionType: 'multiple',
          minSelections: 0,
          maxSelections: 2,
          allowQuantity: false,
          maxQuantityPerOption: 3,
        },
      },
      {
        body: {
          stepId,
          name: 'Tipo inválido',
          slug: 'tipo-invalido',
          selectionType: 'unica',
        },
      },
    ];
    for (const invalid of invalidGroupCases) {
      await api()
        .post(`/api/stores/${storeAId}/catalog/customization-groups`)
        .set(auth(ownerA.token))
        .send(invalid.body)
        .expect(400);
    }

    const group1 = await api()
      .post(`/api/stores/${storeAId}/catalog/customization-groups`)
      .set(auth(ownerA.token))
      .send({
        stepId,
        name: 'Frutas',
        slug: 'frutas',
        description: 'Escolha até 3 frutas.',
        selectionType: 'multiple',
        minSelections: 1,
        maxSelections: 3,
        isRequired: true,
        allowQuantity: true,
        minQuantityPerOption: 1,
        maxQuantityPerOption: 3,
        sortOrder: 1,
      })
      .expect(201);
    group1Id = group1.body.id;
    expect(group1.body).toMatchObject({
      storeId: storeAId,
      stepId,
      name: 'Frutas',
      slug: 'frutas',
      selectionType: 'multiple',
      minSelections: 1,
      maxSelections: 3,
      isRequired: true,
      allowQuantity: true,
      minQuantityPerOption: 1,
      maxQuantityPerOption: 3,
    });
    expect(group1.body.step.id).toBe(stepId);

    await api()
      .post(`/api/stores/${storeAId}/catalog/customization-groups`)
      .set(auth(ownerA.token))
      .send({
        stepId,
        name: 'Frutas duplicadas',
        slug: 'frutas',
        minSelections: 0,
      })
      .expect(409);

    const updatedGroup1 = await api()
      .patch(`/api/stores/${storeAId}/catalog/customization-groups/${group1Id}`)
      .set(auth(ownerA.token))
      .send({ maxSelections: 2, maxQuantityPerOption: 2, description: 'Até 2 opções.' })
      .expect(200);
    expect(updatedGroup1.body).toMatchObject({
      maxSelections: 2,
      maxQuantityPerOption: 2,
      description: 'Até 2 opções.',
    });

    await api()
      .patch(`/api/stores/${storeAId}/catalog/customization-groups/${group1Id}`)
      .set(auth(ownerA.token))
      .send({ minSelections: 0 })
      .expect(400);
    await api()
      .patch(`/api/stores/${storeAId}/catalog/customization-groups/${group1Id}`)
      .set(auth(ownerA.token))
      .send({ allowQuantity: false })
      .expect(400);
    await api()
      .patch(`/api/stores/${storeAId}/catalog/customization-groups/${group1Id}`)
      .set(auth(ownerA.token))
      .send({ sortOrder: 5 })
      .expect(200);

    const group2 = await api()
      .post(`/api/stores/${storeAId}/catalog/customization-groups`)
      .set(auth(ownerA.token))
      .send({
        stepId,
        name: 'Creme da casa',
        slug: 'cremes',
        selectionType: 'single',
        minSelections: 0,
        isRequired: false,
        sortOrder: 2,
      })
      .expect(201);
    group2Id = group2.body.id;
    expect(group2.body).toMatchObject({
      selectionType: 'single',
      minSelections: 0,
      maxSelections: 1,
      isRequired: false,
      allowQuantity: false,
      maxQuantityPerOption: 1,
    });

    const group3 = await api()
      .post(`/api/stores/${storeAId}/catalog/customization-groups`)
      .set(auth(ownerA.token))
      .send({
        stepId,
        name: 'Extras',
        slug: 'extras',
        selectionType: 'multiple',
        minSelections: 0,
        maxSelections: 1,
        sortOrder: 3,
      })
      .expect(201);
    group3Id = group3.body.id;

    const group4 = await api()
      .post(`/api/stores/${storeAId}/catalog/customization-groups`)
      .set(auth(ownerA.token))
      .send({
        stepId,
        name: 'Não vinculado',
        slug: 'nao-vinculado',
        selectionType: 'multiple',
        minSelections: 0,
        maxSelections: 1,
        sortOrder: 4,
      })
      .expect(201);
    group4Id = group4.body.id;

    // Grupo de outra loja é isolado.
    const stepB = await api()
      .post(`/api/stores/${storeBId}/catalog/customization-steps`)
      .set(auth(ownerB.token))
      .send({ name: 'Etapa da Loja B' })
      .expect(201);
    stepBId = stepB.body.id;
    const groupB = await api()
      .post(`/api/stores/${storeBId}/catalog/customization-groups`)
      .set(auth(ownerB.token))
      .send({
        stepId: stepBId,
        name: 'Grupo B',
        slug: 'grupo-b',
        selectionType: 'multiple',
        minSelections: 0,
        maxSelections: 1,
      })
      .expect(201);
    groupBId = groupB.body.id;

    // Ingrediente de outra loja é rejeitado na opção.
    await api()
      .post(`/api/stores/${storeAId}/catalog/customization-groups/${group1Id}/options`)
      .set(auth(ownerA.token))
      .send({ ingredientId: ingredientBId, name: 'Morango da Loja B' })
      .expect(400);

    const optionBanana = await api()
      .post(`/api/stores/${storeAId}/catalog/customization-groups/${group1Id}/options`)
      .set(auth(ownerA.token))
      .send({
        ingredientId: bananaId,
        name: 'Banana',
        priceDeltaCents: 200,
        portionMl: 60,
        maxQuantity: 2,
        isDefault: true,
        sortOrder: 1,
      })
      .expect(201);
    optionBananaId = optionBanana.body.id;
    expect(optionBanana.body).toMatchObject({
      storeId: storeAId,
      groupId: group1Id,
      ingredientId: bananaId,
      name: 'Banana',
      priceDeltaCents: 200,
      portionMl: 60,
      maxQuantity: 2,
      isDefault: true,
      isActive: true,
    });

    await api()
      .post(`/api/stores/${storeAId}/catalog/customization-groups/${group1Id}/options`)
      .set(auth(ownerA.token))
      .send({ name: 'Granola', maxQuantity: 3 })
      .expect(400);
    await api()
      .post(`/api/stores/${storeAId}/catalog/customization-groups/${group1Id}/options`)
      .set(auth(ownerA.token))
      .send({ name: 'Banana' })
      .expect(409);
    await api()
      .post(`/api/stores/${storeAId}/catalog/customization-groups/${group1Id}/options`)
      .set(auth(employee.token))
      .send({ name: 'Sem Permissão' })
      .expect(403);

    const optionMorango = await api()
      .post(`/api/stores/${storeAId}/catalog/customization-groups/${group1Id}/options`)
      .set(auth(ownerA.token))
      .send({ name: 'Morango', priceDeltaCents: 250, maxQuantity: 1, sortOrder: 2 })
      .expect(201);
    optionMorangoId = optionMorango.body.id;

    const optionInactive = await api()
      .post(`/api/stores/${storeAId}/catalog/customization-groups/${group1Id}/options`)
      .set(auth(ownerA.token))
      .send({ name: 'Coco', priceDeltaCents: 150, isActive: false, sortOrder: 3 })
      .expect(201);
    expect(optionInactive.body.isActive).toBe(false);

    await api()
      .post(`/api/stores/${storeAId}/catalog/customization-groups/${group2Id}/options`)
      .set(auth(ownerA.token))
      .send({ name: 'Creme de Ninho', maxQuantity: 2 })
      .expect(400);
    const optionCreme = await api()
      .post(`/api/stores/${storeAId}/catalog/customization-groups/${group2Id}/options`)
      .set(auth(ownerA.token))
      .send({ name: 'Creme de Ninho', priceDeltaCents: 500, portionMl: 40 })
      .expect(201);
    optionCremeId = optionCreme.body.id;

    const updatedOption = await api()
      .patch(
        `/api/stores/${storeAId}/catalog/customization-groups/${group1Id}/options/${optionBananaId}`,
      )
      .set(auth(ownerA.token))
      .send({ priceDeltaCents: 250, maxQuantity: 2, description: 'Fatias frescas.', sortOrder: 2 })
      .expect(200);
    expect(updatedOption.body).toMatchObject({
      priceDeltaCents: 250,
      maxQuantity: 2,
      description: 'Fatias frescas.',
      sortOrder: 2,
    });
    await api()
      .patch(
        `/api/stores/${storeAId}/catalog/customization-groups/${group1Id}/options/${optionBananaId}`,
      )
      .set(auth(ownerA.token))
      .send({ maxQuantity: 3 })
      .expect(400);

    // Opção de outro grupo não é acessível pelo caminho do grupo errado.
    await api()
      .patch(
        `/api/stores/${storeAId}/catalog/customization-groups/${group1Id}/options/${optionCremeId}`,
      )
      .set(auth(ownerA.token))
      .send({ priceDeltaCents: 100 })
      .expect(404);

    // Não é possível reduzir o limite do grupo abaixo da quantidade já configurada em opção.
    const incompatible = await api()
      .patch(`/api/stores/${storeAId}/catalog/customization-groups/${group1Id}`)
      .set(auth(ownerA.token))
      .send({ maxQuantityPerOption: 1 })
      .expect(400);
    expect(incompatible.body.message).toContain('Banana');

    const deletedOption = await api()
      .delete(
        `/api/stores/${storeAId}/catalog/customization-groups/${group1Id}/options/${optionMorangoId}`,
      )
      .set(auth(ownerA.token))
      .expect(200);
    expect(deletedOption.body).toEqual({ id: optionMorangoId, deleted: true });

    const options = await api()
      .get(`/api/stores/${storeAId}/catalog/customization-groups/${group1Id}/options`)
      .set(auth(employee.token))
      .expect(200);
    expect(options.body.items.map((item: any) => item.name)).toEqual(['Banana', 'Coco']);

    const stepsInUse = await api()
      .get(`/api/stores/${storeAId}/catalog/customization-steps`)
      .set(auth(employee.token))
      .expect(200);
    expect(stepsInUse.body.items.find((item: any) => item.id === stepId).groupsCount).toBe(4);

    const auditActions = await prisma.audit_logs.findMany({
      where: {
        store_id: storeAId,
        entity_id: { in: [stepId, tempStepId, group1Id, group2Id, optionBananaId, optionMorangoId] },
      },
      select: { action: true },
      distinct: ['action'],
    });
    expect(auditActions.map((item) => item.action)).toEqual(
      expect.arrayContaining([
        'store.customization_step_created',
        'store.customization_step_updated',
        'store.customization_step_deleted',
        'store.customization_group_created',
        'store.customization_group_updated',
        'store.customization_option_created',
        'store.customization_option_updated',
        'store.customization_option_deleted',
      ]),
    );
  });

  test('10. grupos vinculados ao produto e limites por tamanho respeitam vínculos, regras e proteção de exclusão', async () => {
    const attach1 = await api()
      .post(`/api/stores/${storeAId}/products/${productAId}/customization-groups`)
      .set(auth(ownerA.token))
      .send({ customizationGroupId: group1Id, sortOrder: 1, isActive: true })
      .expect(201);
    attachmentGroup1Id = attach1.body.id;
    expect(attach1.body).toMatchObject({
      storeId: storeAId,
      productId: productAId,
      customizationGroupId: group1Id,
      sortOrder: 1,
      isActive: true,
    });
    await api()
      .post(`/api/stores/${storeAId}/products/${productAId}/customization-groups`)
      .set(auth(ownerA.token))
      .send({ customizationGroupId: group1Id })
      .expect(409);

    const attach2 = await api()
      .post(`/api/stores/${storeAId}/products/${productAId}/customization-groups`)
      .set(auth(ownerA.token))
      .send({ customizationGroupId: group2Id, sortOrder: 2, isActive: true })
      .expect(201);
    attachmentGroup2Id = attach2.body.id;

    const attach3 = await api()
      .post(`/api/stores/${storeAId}/products/${productAId}/customization-groups`)
      .set(auth(ownerA.token))
      .send({ customizationGroupId: group3Id, sortOrder: 3, isActive: false })
      .expect(201);
    attachmentGroup3Id = attach3.body.id;
    expect(attach3.body.isActive).toBe(false);

    // Grupo de outra loja não pode ser associado ao produto da Loja A.
    await api()
      .post(`/api/stores/${storeAId}/products/${productAId}/customization-groups`)
      .set(auth(ownerA.token))
      .send({ customizationGroupId: groupBId })
      .expect(404);
    const groupCrossLog = await latestAudit({
      actor_user_id: ownerA.id,
      action: 'security.cross_store_access_denied',
      store_id: storeAId,
    });
    expect(groupCrossLog?.result).toBe('denied');
    expect((groupCrossLog?.metadata as Record<string, unknown>)?.resourceStoreId).toBe(storeBId);

    const updatedAttach2 = await api()
      .patch(
        `/api/stores/${storeAId}/products/${productAId}/customization-groups/${attachmentGroup2Id}`,
      )
      .set(auth(ownerA.token))
      .send({ sortOrder: 4 })
      .expect(200);
    expect(updatedAttach2.body.sortOrder).toBe(4);

    const attachments = await api()
      .get(`/api/stores/${storeAId}/products/${productAId}/customization-groups`)
      .set(auth(employee.token))
      .expect(200);
    expect(attachments.body.items.map((item: any) => item.id)).toEqual(
      expect.arrayContaining([attachmentGroup1Id, attachmentGroup2Id, attachmentGroup3Id]),
    );
    const group1Attachment = attachments.body.items.find(
      (item: any) => item.id === attachmentGroup1Id,
    );
    expect(group1Attachment.group.options.map((option: any) => option.name)).toEqual([
      'Banana',
      'Coco',
    ]);

    // Limite válido e atualização (upsert) no tamanho de 300 ml.
    const limitCreated = await api()
      .put(
        `/api/stores/${storeAId}/products/${productAId}/sizes/${size300Id}/customization-limits/${group1Id}`,
      )
      .set(auth(ownerA.token))
      .send({ minSelections: 1, maxSelections: 2, isAvailable: true })
      .expect(200);
    limit300Group1Id = limitCreated.body.id;
    expect(limitCreated.body).toMatchObject({
      storeId: storeAId,
      productSizeId: size300Id,
      customizationGroupId: group1Id,
      minSelections: 1,
      maxSelections: 2,
      isAvailable: true,
    });
    const limitUpdated = await api()
      .put(
        `/api/stores/${storeAId}/products/${productAId}/sizes/${size300Id}/customization-limits/${group1Id}`,
      )
      .set(auth(ownerA.token))
      .send({ maxSelections: 1 })
      .expect(200);
    expect(limitUpdated.body.id).toBe(limit300Group1Id);
    expect(limitUpdated.body).toMatchObject({ minSelections: 1, maxSelections: 1 });

    await api()
      .put(
        `/api/stores/${storeAId}/products/${productAId}/sizes/${size300Id}/customization-limits/${group1Id}`,
      )
      .set(auth(ownerA.token))
      .send({ minSelections: 2, maxSelections: 1 })
      .expect(400);
    await api()
      .put(
        `/api/stores/${storeAId}/products/${productAId}/sizes/${size300Id}/customization-limits/${group1Id}`,
      )
      .set(auth(ownerA.token))
      .send({ maxSelections: 3 })
      .expect(400);
    await api()
      .put(
        `/api/stores/${storeAId}/products/${productAId}/sizes/${size300Id}/customization-limits/${group1Id}`,
      )
      .set(auth(ownerA.token))
      .send({ maxSelections: 0 })
      .expect(400);
    await api()
      .put(
        `/api/stores/${storeAId}/products/${productAId}/sizes/${size300Id}/customization-limits/${group2Id}`,
      )
      .set(auth(ownerA.token))
      .send({ maxSelections: 2 })
      .expect(400);
    await api()
      .put(
        `/api/stores/${storeAId}/products/${productAId}/sizes/${size300Id}/customization-limits/${group4Id}`,
      )
      .set(auth(ownerA.token))
      .send({ maxSelections: 1 })
      .expect(400);
    await api()
      .put(
        `/api/stores/${storeAId}/products/${productAId}/sizes/${sizeVitaminaId}/customization-limits/${group1Id}`,
      )
      .set(auth(ownerA.token))
      .send({ maxSelections: 1 })
      .expect(404);
    await api()
      .put(
        `/api/stores/${storeAId}/products/${productAId}/sizes/${size300Id}/customization-limits/${group1Id}`,
      )
      .set(auth(employee.token))
      .send({ maxSelections: 1 })
      .expect(403);

    // Limite temporário no 500 ml é criado e excluído.
    const limit500 = await api()
      .put(
        `/api/stores/${storeAId}/products/${productAId}/sizes/${size500Id}/customization-limits/${group2Id}`,
      )
      .set(auth(ownerA.token))
      .send({ minSelections: 0, maxSelections: 1 })
      .expect(200);
    limit500Group2Id = limit500.body.id;
    const deletedLimit = await api()
      .delete(
        `/api/stores/${storeAId}/products/${productAId}/sizes/${size500Id}/customization-limits/${group2Id}`,
      )
      .set(auth(ownerA.token))
      .expect(200);
    expect(deletedLimit.body).toEqual({
      productSizeId: size500Id,
      customizationGroupId: group2Id,
      deleted: true,
    });

    const limits = await api()
      .get(`/api/stores/${storeAId}/products/${productAId}/customization-limits`)
      .set(auth(employee.token))
      .expect(200);
    expect(limits.body.items.map((item: any) => item.id)).toEqual([limit300Group1Id]);

    // Desvincula e exclui o grupo 2; grupo 3 continua vinculado e não pode ser excluído.
    const detached = await api()
      .delete(
        `/api/stores/${storeAId}/products/${productAId}/customization-groups/${attachmentGroup2Id}`,
      )
      .set(auth(ownerA.token))
      .expect(200);
    expect(detached.body).toEqual({ id: attachmentGroup2Id, detached: true });
    const group2Deleted = await api()
      .delete(`/api/stores/${storeAId}/catalog/customization-groups/${group2Id}`)
      .set(auth(ownerA.token))
      .expect(200);
    expect(group2Deleted.body).toEqual({ id: group2Id, deleted: true });

    await api()
      .delete(`/api/stores/${storeAId}/catalog/customization-groups/${group3Id}`)
      .set(auth(ownerA.token))
      .expect(409);
    const group4Deleted = await api()
      .delete(`/api/stores/${storeAId}/catalog/customization-groups/${group4Id}`)
      .set(auth(ownerA.token))
      .expect(200);
    expect(group4Deleted.body).toEqual({ id: group4Id, deleted: true });

    // Categoria em uso e etapa com grupos também não podem ser excluídas.
    await api()
      .delete(`/api/stores/${storeAId}/catalog/categories/${categoryAId}`)
      .set(auth(ownerA.token))
      .expect(409);
    await api()
      .delete(`/api/stores/${storeAId}/catalog/customization-steps/${stepId}`)
      .set(auth(ownerA.token))
      .expect(409);

    const auditActions = await prisma.audit_logs.findMany({
      where: {
        store_id: storeAId,
        action: {
          in: [
            'store.product_customization_group_attached',
            'store.product_customization_group_updated',
            'store.product_customization_group_detached',
            'store.product_size_limit_upserted',
            'store.product_size_limit_deleted',
            'store.customization_group_deleted',
          ],
        },
      },
      select: { action: true },
      distinct: ['action'],
    });
    expect(auditActions.map((item) => item.action)).toEqual(
      expect.arrayContaining([
        'store.product_customization_group_attached',
        'store.product_customization_group_updated',
        'store.product_customization_group_detached',
        'store.product_size_limit_upserted',
        'store.product_size_limit_deleted',
        'store.customization_group_deleted',
      ]),
    );
    expect(optionCremeId).toBeTruthy();
    expect(linkAcaiInactiveId).toBeTruthy();
    expect(pendingStoreId).toBeTruthy();
    expect(disabledStoreId).toBeTruthy();
  });

  test('11. catálogo público expõe apenas loja aprovada e habilitada, itens ativos/disponíveis e limites vigentes', async () => {
    const catalog = await api().get(`/api/stores/public/${storeASlug}/catalog`).expect(200);
    expect(catalog.body.store).toMatchObject({
      id: storeAId,
      name: 'Loja A Catálogo',
      slug: storeASlug,
    });
    expect(catalog.body.store.ownerUserId).toBeUndefined();
    expect(catalog.body.store.documentNumber).toBeUndefined();

    expect(catalog.body.categories.map((item: any) => item.id)).toEqual([categoryAId]);
    expect(catalog.body.categories[0]).toMatchObject({
      name: 'Açaís e bases',
      description: 'Bases e vitaminas.',
      sortOrder: 5,
    });

    const productIds = catalog.body.products.map((product: any) => product.id);
    expect(productIds).toEqual(expect.arrayContaining([productAId, productVitaminaId]));
    expect(productIds).not.toContain(productHiddenId);
    expect(productIds).not.toContain(productInactiveCategoryId);
    expect(productIds).not.toContain(productInactiveId);
    expect(productIds).not.toContain(productBId);

    const productA = catalog.body.products.find((product: any) => product.id === productAId);
    expect(productA).toMatchObject({
      categoryId: categoryAId,
      name: 'Açaí Tradicional',
      slug: 'acai-tradicional',
      productKind: 'acai_tradicional',
      strawPolicy: 'never',
      mixStyle: 'layered',
      basePriceCents: 2500,
      requiresCustomizer: true,
      sortOrder: 1,
    });

    expect(productA.sizes.map((size: any) => size.id)).toEqual([size300Id, size500Id]);
    const publicSize300 = productA.sizes.find((size: any) => size.id === size300Id);
    expect(publicSize300).toMatchObject({
      name: '300 ml',
      volumeMl: 300,
      priceCents: 2100,
      compareAtPriceCents: null,
      isDefault: false,
      sortOrder: 5,
    });
    const publicSize500 = productA.sizes.find((size: any) => size.id === size500Id);
    expect(publicSize500).toMatchObject({ priceCents: 2500, isDefault: true });

    expect(productA.variants.map((variant: any) => variant.id)).toEqual([productVariantId]);
    expect(productA.variants[0]).toMatchObject({
      name: 'Com leite condensado',
      sku: 'ACAI-LEITE-2',
      priceDeltaCents: 350,
    });

    expect(productA.ingredients).toHaveLength(1);
    expect(productA.ingredients[0]).toMatchObject({
      ingredientId: bananaId,
      name: 'Banana Prata',
      slug: 'banana-organica',
      allergens: ['Glúten', 'Leite'],
      isDefault: true,
      extraPriceCents: 300,
      maxQuantity: 2,
      sortOrder: 5,
    });
    expect(productA.ingredients[0].category).toMatchObject({ slug: 'frutas' });
    expect(productA.ingredients[0].variants).toHaveLength(1);
    expect(productA.ingredients[0].variants[0]).toMatchObject({
      id: bananaVariantId,
      key: 'inteira',
      name: 'Banana Inteira',
      priceDeltaCents: 200,
      textureFile: 'frutas/banana_inteira_v2.png',
      sortOrder: 5,
    });

    expect(productA.customizationGroups).toHaveLength(1);
    expect(productA.customizationGroups[0]).toMatchObject({
      id: group1Id,
      name: 'Frutas',
      slug: 'frutas',
      selectionType: 'multiple',
      minSelections: 1,
      maxSelections: 2,
      isRequired: true,
      allowQuantity: true,
      minQuantityPerOption: 1,
      maxQuantityPerOption: 2,
      sortOrder: 1,
    });
    expect(productA.customizationGroups[0].step).toMatchObject({
      id: stepId,
      name: 'Monte seu açaí',
      sortOrder: 2,
    });
    expect(productA.customizationGroups[0].options.map((option: any) => option.name)).toEqual([
      'Banana',
    ]);
    expect(productA.customizationGroups[0].options[0]).toMatchObject({
      id: optionBananaId,
      ingredientId: bananaId,
      priceDeltaCents: 250,
      portionMl: 60,
      maxQuantity: 2,
      isDefault: true,
      sortOrder: 2,
    });

    expect(productA.sizeCustomizationLimits).toHaveLength(1);
    expect(productA.sizeCustomizationLimits[0]).toMatchObject({
      id: limit300Group1Id,
      productSizeId: size300Id,
      customizationGroupId: group1Id,
      minSelections: 1,
      maxSelections: 1,
    });

    const vitamina = catalog.body.products.find(
      (product: any) => product.id === productVitaminaId,
    );
    expect(vitamina).toMatchObject({
      productKind: 'vitamina',
      strawPolicy: 'required',
      mixStyle: 'homogeneous',
      requiresCustomizer: false,
    });
    expect(vitamina.sizes.map((size: any) => size.id)).toEqual([sizeVitaminaId]);

    // Loja pendente, desabilitada ou inexistente não têm catálogo público.
    await api().get(`/api/stores/public/${storePendingSlug}/catalog`).expect(404);
    await api().get(`/api/stores/public/${storeDisabledSlug}/catalog`).expect(404);
    await api().get('/api/stores/public/loja-inexistente/catalog').expect(404);
  });

  test('12. funcionário sem permissão de gerenciamento apenas consulta; ações administrativas e auditorias estão completas', async () => {
    // Consultas permitidas pela função store_catalog.view.
    await api()
      .get(`/api/stores/${storeAId}/catalog/categories`)
      .set(auth(employee.token))
      .expect(200);
    await api()
      .get(`/api/stores/${storeAId}/catalog/ingredients`)
      .set(auth(employee.token))
      .expect(200);
    await api()
      .get(`/api/stores/${storeAId}/catalog/customization-steps`)
      .set(auth(employee.token))
      .expect(200);
    await api()
      .get(`/api/stores/${storeAId}/catalog/customization-groups`)
      .set(auth(employee.token))
      .expect(200);
    await api()
      .get(`/api/stores/${storeAId}/catalog/customization-groups/${group1Id}/options`)
      .set(auth(employee.token))
      .expect(200);
    await api()
      .get(`/api/stores/${storeAId}/products/${productAId}/sizes`)
      .set(auth(employee.token))
      .expect(200);
    await api()
      .get(`/api/stores/${storeAId}/products/${productAId}/variants`)
      .set(auth(employee.token))
      .expect(200);
    await api()
      .get(`/api/stores/${storeAId}/products/${productAId}/ingredients`)
      .set(auth(employee.token))
      .expect(200);
    await api()
      .get(`/api/stores/${storeAId}/products/${productAId}/customization-groups`)
      .set(auth(employee.token))
      .expect(200);
    await api()
      .get(`/api/stores/${storeAId}/products/${productAId}/customization-limits`)
      .set(auth(employee.token))
      .expect(200);

    // Mutações exigem permissão específica e são negadas sem alterar dados.
    const deniedRequests = [
      api()
        .post(`/api/stores/${storeAId}/catalog/categories`)
        .set(auth(employee.token))
        .send({ name: 'Negada', slug: 'negada' }),
      api()
        .post(`/api/stores/${storeAId}/catalog/ingredients`)
        .set(auth(employee.token))
        .send({ name: 'Negado', slug: 'negado', categoryId: ingredientCategoryBySlug.frutas }),
      api()
        .patch(`/api/stores/${storeAId}/catalog/ingredients/${bananaId}/availability`)
        .set(auth(employee.token))
        .send({ isAvailable: false }),
      api()
        .post(`/api/stores/${storeAId}/catalog/customization-groups`)
        .set(auth(employee.token))
        .send({ stepId, name: 'Negado', slug: 'negado' }),
      api()
        .post(`/api/stores/${storeAId}/products/${productAId}/sizes`)
        .set(auth(employee.token))
        .send({ name: 'Negado', volumeMl: 800, priceCents: 1000 }),
      api()
        .post(`/api/stores/${storeAId}/products/${productAId}/variants`)
        .set(auth(employee.token))
        .send({ name: 'Negado' }),
      api()
        .post(`/api/stores/${storeAId}/products/${productAId}/ingredients`)
        .set(auth(employee.token))
        .send({ ingredientId: bananaId }),
      api()
        .post(`/api/stores/${storeAId}/products/${productAId}/customization-groups`)
        .set(auth(employee.token))
        .send({ customizationGroupId: group1Id }),
      api()
        .put(
          `/api/stores/${storeAId}/products/${productAId}/sizes/${size300Id}/customization-limits/${group1Id}`,
        )
        .set(auth(employee.token))
        .send({ maxSelections: 1 }),
    ];
    const responses = await Promise.all(deniedRequests);
    for (const response of responses) {
      expect(response.status).toBe(403);
    }

    // Cliente não acessa painel do catálogo.
    await api()
      .get(`/api/stores/${storeAId}/catalog/categories`)
      .set(auth(customer.token))
      .expect(403);
    const customerDenied = await latestAudit({
      actor_user_id: customer.id,
      action: 'security.store_access_denied',
    });
    expect(customerDenied?.reason).toBe('profile_not_allowed');

    const expectedActions = [
      'store.ingredients_reference_imported',
      'store.ingredient_created',
      'store.ingredient_updated',
      'store.ingredient_availability_updated',
      'store.ingredient_deleted',
      'store.ingredient_variant_created',
      'store.ingredient_variant_updated',
      'store.ingredient_variant_deleted',
      'store.product_category_created',
      'store.product_category_updated',
      'store.product_category_deleted',
      'store.product_created',
      'store.product_updated',
      'store.product_size_created',
      'store.product_size_updated',
      'store.product_size_availability_updated',
      'store.product_size_deleted',
      'store.product_variant_created',
      'store.product_variant_updated',
      'store.product_variant_deleted',
      'store.product_ingredient_added',
      'store.product_ingredient_updated',
      'store.product_ingredient_removed',
      'store.customization_step_created',
      'store.customization_step_updated',
      'store.customization_step_deleted',
      'store.customization_group_created',
      'store.customization_group_updated',
      'store.customization_group_deleted',
      'store.customization_option_created',
      'store.customization_option_updated',
      'store.customization_option_deleted',
      'store.product_customization_group_attached',
      'store.product_customization_group_updated',
      'store.product_customization_group_detached',
      'store.product_size_limit_upserted',
      'store.product_size_limit_deleted',
    ];
    const logged = await prisma.audit_logs.findMany({
      where: {
        store_id: storeAId,
        actor_user_id: ownerA.id,
        action: { in: expectedActions },
        result: 'success',
      },
      select: { action: true },
      distinct: ['action'],
    });
    expect(logged.map((item) => item.action).sort()).toEqual([...expectedActions].sort());

    const crossStoreLogs = await prisma.audit_logs.findMany({
      where: {
        store_id: storeAId,
        actor_user_id: ownerA.id,
        action: 'security.cross_store_access_denied',
        result: 'denied',
      },
      select: { id: true, metadata: true },
    });
    expect(crossStoreLogs.length).toBeGreaterThanOrEqual(4);
    for (const log of crossStoreLogs) {
      expect((log.metadata as Record<string, unknown>)?.resourceStoreId).toBe(storeBId);
    }

    const employeeDeniedLogs = await prisma.audit_logs.count({
      where: {
        store_id: storeAId,
        actor_user_id: employee.id,
        action: 'security.store_access_denied',
        result: 'denied',
        reason: 'missing_store_permission',
      },
    });
    expect(employeeDeniedLogs).toBeGreaterThanOrEqual(5);
  });
});
