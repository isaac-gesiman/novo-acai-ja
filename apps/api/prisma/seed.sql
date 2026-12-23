-- Dados de referência do Novo Açaí Já.
-- Idempotente: pode ser executado novamente sem duplicar registros.
-- Não contém credenciais nem dados pessoais.

INSERT INTO roles (slug, name, description, is_system) VALUES
  ('customer', 'Cliente', 'Compra em lojas aprovadas e acompanha seus pedidos.', true),
  ('store_admin', 'Administrador de loja', 'Responsável legal por uma loja e seu catálogo.', true),
  ('store_employee', 'Funcionário de loja', 'Colaborador vinculado a uma loja com permissões definidas pelo lojista.', true),
  ('courier', 'Entregador', 'Recebe ofertas e realiza entregas de pedidos.', true),
  ('super_admin', 'Superadministrador', 'Administra aprovações, assinaturas, disputas, usuários e auditoria da plataforma.', true)
ON CONFLICT (slug) DO UPDATE
  SET name = EXCLUDED.name,
      description = EXCLUDED.description,
      is_system = EXCLUDED.is_system;

INSERT INTO permissions (slug, description) VALUES
  ('users.read_self', 'Consultar e editar os próprios dados.'),
  ('users.manage', 'Gerenciar usuários da plataforma.'),
  ('roles.manage', 'Atribuir e revogar perfis de usuários.'),
  ('stores.read_public', 'Consultar lojas aprovadas e seus catálogos públicos.'),
  ('stores.manage_own', 'Gerenciar a própria loja.'),
  ('stores.approve', 'Aprovar, rejeitar ou suspender lojas.'),
  ('store_members.manage', 'Gerenciar funcionários, funções e permissões da loja.'),
  ('store_catalog.manage', 'Gerenciar produtos, ingredientes, tamanhos, preços e personalizador da loja.'),
  ('store_orders.manage', 'Aceitar e acompanhar pedidos da loja.'),
  ('store_reports.view', 'Consultar relatórios da loja.'),
  ('store_finance.view', 'Consultar dados financeiros da loja.'),
  ('couriers.manage_own', 'Gerenciar o próprio cadastro de entregador.'),
  ('couriers.approve', 'Aprovar, rejeitar ou suspender entregadores.'),
  ('courier_deliveries.manage_own', 'Aceitar, recusar e acompanhar as próprias entregas.'),
  ('courier_documents.read_own', 'Visualizar os próprios documentos privados de entregador.'),
  ('courier_documents.review', 'Revisar e visualizar documentos privados de entregadores.'),
  ('orders.read_own', 'Consultar os próprios pedidos.'),
  ('orders.read_all', 'Consultar pedidos de qualquer loja.'),
  ('payments.manage', 'Gerenciar pagamentos, reembolsos e conciliação.'),
  ('subscriptions.manage', 'Gerenciar planos e assinaturas das lojas.'),
  ('coupons.manage', 'Gerenciar cupons da loja.'),
  ('campaigns.manage', 'Gerenciar campanhas da loja.'),
  ('reviews.moderate', 'Moderar avaliações.'),
  ('notifications.manage', 'Gerenciar notificações e preferências.'),
  ('audit.view', 'Consultar trilha de auditoria.'),
  ('admin_records.manage', 'Registrar decisões administrativas.'),
  ('data_requests.manage', 'Atender solicitações de dados (LGPD).'),
  ('store_settings.manage', 'Gerenciar configurações gerais da loja.'),
  ('store_roles.manage', 'Criar e configurar funções e permissões da loja.'),
  ('store_catalog.view', 'Visualizar o cardápio e o catálogo da loja.'),
  ('store_ingredients.manage', 'Gerenciar ingredientes e complementos da loja.'),
  ('store_products.availability', 'Alterar disponibilidade e ativação de produtos da loja.'),
  ('store_orders.view', 'Visualizar pedidos da loja.'),
  ('store_orders.accept', 'Aceitar pedidos da loja.'),
  ('store_orders.prepare', 'Atualizar pedidos para preparação.'),
  ('store_orders.ready', 'Marcar pedidos como prontos.'),
  ('store_deliveries.view', 'Visualizar entregas vinculadas à loja.'),
  ('store_couriers.manage', 'Gerenciar entregadores vinculados à loja.'),
  ('store_finance.bank_data.view', 'Visualizar contas e dados bancários mascarados da loja.'),
  ('store_finance.receivables.view', 'Visualizar recebíveis e valores financeiros da loja.'),
  ('store_finance.settings.manage', 'Gerenciar configurações financeiras da loja.'),
  ('store_subscriptions.view', 'Visualizar a assinatura da loja.')
ON CONFLICT (slug) DO UPDATE
  SET description = EXCLUDED.description;

-- Recria os vínculos dos papéis globais de sistema de forma idempotente.
-- As permissões de escopo de loja são distribuídas pelo lojista em store_role_permissions.
DELETE FROM role_permissions rp
USING roles r
WHERE rp.role_id = r.id
  AND r.slug IN ('customer', 'store_admin', 'store_employee', 'courier', 'super_admin');

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM (VALUES
  ('customer', 'users.read_self'),
  ('customer', 'stores.read_public'),
  ('customer', 'orders.read_own'),
  ('store_admin', 'users.read_self'),
  ('store_admin', 'stores.read_public'),
  ('store_admin', 'orders.read_own'),
  ('store_admin', 'stores.manage_own'),
  ('store_admin', 'store_settings.manage'),
  ('store_admin', 'store_members.manage'),
  ('store_admin', 'store_roles.manage'),
  ('store_admin', 'store_catalog.view'),
  ('store_admin', 'store_catalog.manage'),
  ('store_admin', 'store_ingredients.manage'),
  ('store_admin', 'store_products.availability'),
  ('store_admin', 'store_orders.view'),
  ('store_admin', 'store_orders.accept'),
  ('store_admin', 'store_orders.prepare'),
  ('store_admin', 'store_orders.ready'),
  ('store_admin', 'store_orders.manage'),
  ('store_admin', 'store_deliveries.view'),
  ('store_admin', 'store_couriers.manage'),
  ('store_admin', 'store_reports.view'),
  ('store_admin', 'store_finance.view'),
  ('store_admin', 'store_finance.bank_data.view'),
  ('store_admin', 'store_finance.receivables.view'),
  ('store_admin', 'store_finance.settings.manage'),
  ('store_admin', 'store_subscriptions.view'),
  ('store_admin', 'coupons.manage'),
  ('store_admin', 'campaigns.manage'),
  ('store_admin', 'reviews.moderate'),
  ('store_employee', 'users.read_self'),
  ('store_employee', 'stores.read_public'),
  ('courier', 'users.read_self'),
  ('courier', 'stores.read_public'),
  ('courier', 'couriers.manage_own'),
  ('courier', 'courier_deliveries.manage_own'),
  ('courier', 'courier_documents.read_own'),
  ('courier', 'orders.read_own')
) AS v(role_slug, permission_slug)
JOIN roles r ON r.slug = v.role_slug
JOIN permissions p ON p.slug = v.permission_slug
ON CONFLICT DO NOTHING;

-- Superadministrador recebe todas as permissões cadastradas.
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.slug = 'super_admin'
ON CONFLICT DO NOTHING;

INSERT INTO ingredient_categories (slug, name, description, sort_order) VALUES
  ('acai', 'Açaí e bases', 'Bases de açaí tradicional e vitaminas.', 10),
  ('frutas', 'Frutas', 'Frutas em pedaços, fatias ou polpas.', 20),
  ('cremes', 'Cremes', 'Cremes e pastas.', 30),
  ('coberturas', 'Coberturas', 'Caldas e coberturas líquidas.', 40),
  ('complementos', 'Complementos', 'Farelos, granulados e complementos diversos.', 50),
  ('barras', 'Barras', 'Barras de chocolate e similares.', 60),
  ('bombons', 'Bombons', 'Bombons e doces.', 70),
  ('wafer', 'Wafers', 'Wafers e biscoitos recheados.', 80),
  ('oreo_biscoitos', 'Biscoitos e cookies', 'Biscoitos, cookies e brownies.', 90),
  ('outros', 'Outros', 'Outros ingredientes e tubetes.', 100)
ON CONFLICT (slug) DO UPDATE
  SET name = EXCLUDED.name,
      description = EXCLUDED.description,
      sort_order = EXCLUDED.sort_order;

-- Planos definidos nas regras obrigatórias: R$ 50/mês e R$ 500/ano, com 30 dias de teste.
INSERT INTO subscription_plans (slug, name, interval, price_cents, trial_days, is_active) VALUES
  ('mensal', 'Plano Mensal', 'monthly', 5000, 30, true),
  ('anual', 'Plano Anual', 'yearly', 50000, 30, true)
ON CONFLICT (slug) DO UPDATE
  SET name = EXCLUDED.name,
      interval = EXCLUDED.interval,
      price_cents = EXCLUDED.price_cents,
      trial_days = EXCLUDED.trial_days,
      is_active = EXCLUDED.is_active;
