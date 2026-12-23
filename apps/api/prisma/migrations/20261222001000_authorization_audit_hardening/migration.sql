-- Migration 010: autorização por loja, permissões granulares e auditoria com resultado/motivo.
-- - Adiciona result e reason em audit_logs (tabela continua imutável por trigger).
-- - Adiciona permissões granulares de loja e de documentos privados de entregador.
-- - Ajusta vínculos globais dos perfis de sistema (funcionário não recebe finanças automaticamente).

ALTER TABLE audit_logs
  ADD COLUMN result text NOT NULL DEFAULT 'success',
  ADD COLUMN reason text;

ALTER TABLE audit_logs
  ADD CONSTRAINT audit_logs_result_check CHECK (result IN ('success', 'denied', 'failure')),
  ADD CONSTRAINT audit_logs_reason_length_check CHECK (reason IS NULL OR length(btrim(reason)) BETWEEN 1 AND 500);

CREATE INDEX audit_logs_result_created_idx ON audit_logs (result, created_at DESC);

INSERT INTO permissions (slug, description) VALUES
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
  ('store_subscriptions.view', 'Visualizar a assinatura da loja.'),
  ('courier_documents.read_own', 'Visualizar os próprios documentos privados de entregador.'),
  ('courier_documents.review', 'Revisar e visualizar documentos privados de entregadores.')
ON CONFLICT (slug) DO UPDATE
  SET description = EXCLUDED.description;

-- Perfis globais de sistema: o funcionário não recebe permissões financeiras nem
-- administração geral automaticamente; o lojista recebe o conjunto de permissões
-- de loja que poderá distribuir nas funções configuradas por loja.
DELETE FROM role_permissions rp
USING roles r, permissions p
WHERE rp.role_id = r.id
  AND rp.permission_id = p.id
  AND r.slug = 'store_employee'
  AND p.slug IN ('store_orders.manage', 'store_reports.view');

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.slug IN (
  'stores.manage_own',
  'store_settings.manage',
  'store_members.manage',
  'store_roles.manage',
  'store_catalog.view',
  'store_catalog.manage',
  'store_ingredients.manage',
  'store_products.availability',
  'store_orders.view',
  'store_orders.accept',
  'store_orders.prepare',
  'store_orders.ready',
  'store_orders.manage',
  'store_deliveries.view',
  'store_couriers.manage',
  'store_reports.view',
  'store_finance.view',
  'store_finance.bank_data.view',
  'store_finance.receivables.view',
  'store_finance.settings.manage',
  'store_subscriptions.view',
  'coupons.manage',
  'campaigns.manage',
  'reviews.moderate'
)
WHERE r.slug = 'store_admin'
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.slug = 'courier_documents.read_own'
WHERE r.slug = 'courier'
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.slug = 'super_admin'
ON CONFLICT DO NOTHING;
