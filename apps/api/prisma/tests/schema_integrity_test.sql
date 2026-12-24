-- Testes de integridade do schema e das migrations do Novo Açaí Já.
-- Execute com psql após aplicar as migrations e o seed:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/tests/schema_integrity_test.sql
-- Todo o teste roda em uma transação e é revertido ao final.

\set ON_ERROR_STOP on

BEGIN;

CREATE FUNCTION pg_temp.assert_fails(p_sql text, p_state text, p_label text)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN OTHERS THEN
    IF SQLSTATE <> p_state THEN
      RAISE EXCEPTION 'FALHA [%]: esperado SQLSTATE %, obtido % (%)', p_label, p_state, SQLSTATE, SQLERRM;
    END IF;
    RETURN;
  END;
  RAISE EXCEPTION 'FALHA [%]: comando deveria falhar com SQLSTATE %, mas teve sucesso: %', p_label, p_state, p_sql;
END;
$$;

-- 1. Estrutura, extensões, tipos monetários e dados de referência.
DO $$
DECLARE
  v_count integer;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'postgis') THEN
    RAISE EXCEPTION 'FALHA [estrutura]: extensão PostGIS não instalada';
  END IF;

  SELECT count(*) INTO v_count
  FROM information_schema.tables
  WHERE table_schema = 'public'
    AND table_type = 'BASE TABLE'
    AND table_name NOT IN ('spatial_ref_sys', '_prisma_migrations');
  IF v_count <> 78 THEN
    RAISE EXCEPTION 'FALHA [estrutura]: esperadas 78 tabelas de domínio, encontradas %', v_count;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND column_name LIKE '%_cents'
      AND data_type <> 'bigint'
  ) THEN
    RAISE EXCEPTION 'FALHA [estrutura]: existe coluna monetária que não é BIGINT (centavos)';
  END IF;

  IF (SELECT count(*) FROM roles) <> 5 THEN
    RAISE EXCEPTION 'FALHA [seed]: esperados 5 papéis globais';
  END IF;
  IF (SELECT count(*) FROM permissions) <> 42 THEN
    RAISE EXCEPTION 'FALHA [seed]: esperadas 42 permissões';
  END IF;
  IF (SELECT count(*) FROM role_permissions) <> 80 THEN
    RAISE EXCEPTION 'FALHA [seed]: esperados 80 vínculos papel-permissão';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM role_permissions rp
    JOIN roles r ON r.id = rp.role_id
    JOIN permissions p ON p.id = rp.permission_id
    WHERE r.slug = 'store_employee'
      AND p.slug IN (
        'store_finance.view',
        'store_finance.bank_data.view',
        'store_finance.receivables.view',
        'store_finance.settings.manage',
        'store_subscriptions.view',
        'store_members.manage',
        'store_roles.manage'
      )
  ) THEN
    RAISE EXCEPTION 'FALHA [seed]: funcionário não pode receber permissões financeiras/administrativas automaticamente';
  END IF;
  IF (SELECT count(*) FROM role_permissions rp JOIN roles r ON r.id = rp.role_id WHERE r.slug = 'super_admin')
     <> (SELECT count(*) FROM permissions) THEN
    RAISE EXCEPTION 'FALHA [seed]: superadministrador deve possuir todas as permissões';
  END IF;
  IF (SELECT count(*) FROM ingredient_categories) <> 10 THEN
    RAISE EXCEPTION 'FALHA [seed]: esperadas 10 categorias de ingredientes';
  END IF;
  IF (SELECT price_cents FROM subscription_plans WHERE slug = 'mensal') <> 5000 THEN
    RAISE EXCEPTION 'FALHA [seed]: plano mensal deve custar 5000 centavos';
  END IF;
  IF (SELECT price_cents FROM subscription_plans WHERE slug = 'anual') <> 50000 THEN
    RAISE EXCEPTION 'FALHA [seed]: plano anual deve custar 50000 centavos';
  END IF;
  IF EXISTS (SELECT 1 FROM subscription_plans WHERE trial_days <> 30) THEN
    RAISE EXCEPTION 'FALHA [seed]: planos devem ter 30 dias de teste';
  END IF;
END;
$$;

-- 2. Dados de apoio.
INSERT INTO users (id, email, password_hash, full_name) VALUES
  ('00000000-0000-0000-0000-000000000001', 'cliente@teste.local', 'hash', 'Cliente Teste'),
  ('00000000-0000-0000-0000-000000000002', 'lojista@teste.local', 'hash', 'Lojista Teste'),
  ('00000000-0000-0000-0000-000000000003', 'entregador@teste.local', 'hash', 'Entregador Teste'),
  ('00000000-0000-0000-0000-000000000004', 'admin@teste.local', 'hash', 'Admin Teste'),
  ('00000000-0000-0000-0000-000000000006', 'entregador2@teste.local', 'hash', 'Entregador Dois');

INSERT INTO stores (
  id, owner_user_id, name, legal_name, document_type, document_number, slug,
  status, is_enabled, approved_at
) VALUES
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002',
   'Loja A', 'Loja A Ltda', 'cnpj', '11111111000101', 'loja-a', 'approved', true, now()),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000002',
   'Loja B', 'Loja B Ltda', 'cnpj', '22222222000102', 'loja-b', 'approved', true, now());

INSERT INTO product_categories (id, store_id, name, slug) VALUES
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Açaís', 'acais'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 'Açaís', 'acais');

INSERT INTO products (
  id, store_id, category_id, name, slug, product_kind, straw_policy, mix_style, base_price_cents
) VALUES
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
   '20000000-0000-0000-0000-000000000001', 'Açaí 500 ml', 'acai-500',
   'acai_tradicional', 'never', 'layered', 2000),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002',
   '20000000-0000-0000-0000-000000000002', 'Outro', 'outro',
   'other', 'never', 'not_applicable', 1000);

INSERT INTO product_sizes (id, product_id, store_id, name, volume_ml, price_cents, is_default) VALUES
  ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-000000000001', '500 ml', 500, 2000, true);

INSERT INTO ingredients (id, store_id, category_id, name, slug) VALUES
  ('50000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
   (SELECT id FROM ingredient_categories WHERE slug = 'frutas'), 'Banana', 'banana'),
  ('50000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002',
   (SELECT id FROM ingredient_categories WHERE slug = 'frutas'), 'Banana', 'banana');

INSERT INTO customer_addresses (
  id, customer_id, recipient_name, postal_code, street, number, neighborhood, city, state,
  location, is_default, is_favorite
) VALUES
  ('70000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001',
   'Cliente Teste', '01001000', 'Praça da Sé', '100', 'Sé', 'São Paulo', 'SP',
   ST_SetSRID(ST_MakePoint(-46.6333, -23.5505), 4326)::geography, true, true);

INSERT INTO courier_profiles (id, user_id, cnh_number, cnh_category, status, approved_at) VALUES
  ('60000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003',
   '12345678900', 'B', 'approved', now()),
  ('60000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000006',
   '98765432100', 'B', 'approved', now());

INSERT INTO delivery_zones (id, store_id, name, area) VALUES
  ('11000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
   'Centro', ST_GeogFromText('SRID=4326;MULTIPOLYGON(((-47 -24, -46 -24, -46 -23, -47 -23, -47 -24)))'));

INSERT INTO orders (
  id, order_code, store_id, customer_id, status, fulfillment_type, payment_method,
  customer_address_id, subtotal_cents, discount_cents, delivery_fee_cents, total_cents,
  store_snapshot, customer_snapshot, delivery_address_snapshot
) VALUES (
  '80000000-0000-0000-0000-000000000001', 'TEST-0001',
  '10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001',
  'received', 'delivery', 'pix', '70000000-0000-0000-0000-000000000001',
  2000, 200, 500, 2300,
  '{"name":"Loja A"}'::jsonb, '{"name":"Cliente Teste"}'::jsonb, '{"street":"Praça da Sé","number":"100"}'::jsonb
);

INSERT INTO order_items (
  id, order_id, store_id, product_id, product_size_id, product_name, product_kind_snapshot,
  size_name_snapshot, volume_ml_snapshot, unit_base_price_cents, customizations_unit_total_cents,
  unit_total_cents, quantity, line_total_cents
) VALUES (
  '81000000-0000-0000-0000-000000000001', '80000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001',
  '40000000-0000-0000-0000-000000000001', 'Açaí 500 ml', 'acai_tradicional',
  '500 ml', 500, 2000, 0, 2000, 1, 2000
);

INSERT INTO order_item_customizations (
  id, order_item_id, store_id, ingredient_id, group_name_snapshot, option_name_snapshot,
  ingredient_name_snapshot, quantity, unit_price_delta_cents, total_price_delta_cents, allergens_snapshot
) VALUES (
  '82000000-0000-0000-0000-000000000001', '81000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001',
  'Frutas', 'Banana', 'Banana', 1, 0, 0, ARRAY['nenhum']
);

INSERT INTO deliveries (
  id, order_id, store_id, courier_id, status, pickup_location, dropoff_location,
  delivery_fee_cents, courier_amount_cents
) VALUES (
  '90000000-0000-0000-0000-000000000001', '80000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001',
  'accepted',
  ST_SetSRID(ST_MakePoint(-46.6333, -23.5505), 4326)::geography,
  ST_SetSRID(ST_MakePoint(-46.6400, -23.5600), 4326)::geography,
  500, 500
);

INSERT INTO coupons (id, store_id, code, discount_type, discount_value) VALUES
  ('a0000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
   'TESTE10', 'fixed', 100);

-- 3. Regras de negócio e restrições.
SELECT pg_temp.assert_fails(
  $$INSERT INTO users (email, password_hash, full_name) VALUES ('MAIUSCULO@TESTE.LOCAL', 'hash', 'Teste')$$,
  '23514', 'e-mail deve ser minúsculo'
);

SELECT pg_temp.assert_fails(
  $$INSERT INTO products (store_id, name, slug, base_price_cents)
    VALUES ('10000000-0000-0000-0000-000000000001', 'Negativo', 'negativo', -1)$$,
  '23514', 'preço negativo'
);

SELECT pg_temp.assert_fails(
  $$INSERT INTO products (store_id, name, slug, product_kind, straw_policy, mix_style)
    VALUES ('10000000-0000-0000-0000-000000000001', 'Açaí com canudo', 'acai-canudo',
            'acai_tradicional', 'required', 'layered')$$,
  '23514', 'açaí tradicional nunca usa canudo'
);

SELECT pg_temp.assert_fails(
  $$INSERT INTO products (store_id, name, slug, product_kind, straw_policy, mix_style)
    VALUES ('10000000-0000-0000-0000-000000000001', 'Vitamina sem canudo', 'vitamina-sem-canudo',
            'vitamina', 'never', 'homogeneous')$$,
  '23514', 'vitamina sempre usa canudo'
);

SELECT pg_temp.assert_fails(
  $$INSERT INTO products (store_id, category_id, name, slug)
    VALUES ('10000000-0000-0000-0000-000000000001',
            '20000000-0000-0000-0000-000000000002', 'Produto cruzado', 'produto-cruzado')$$,
  '23503', 'produto não pode usar categoria de outra loja'
);

SELECT pg_temp.assert_fails(
  $$INSERT INTO product_ingredients (product_id, store_id, ingredient_id)
    VALUES ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
            '50000000-0000-0000-0000-000000000002')$$,
  '23503', 'produto não pode usar ingrediente de outra loja'
);

INSERT INTO ingredient_variants (
  id, store_id, ingredient_id, variant_key, name, price_delta_cents, texture_file
) VALUES (
  '51000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
  '50000000-0000-0000-0000-000000000001', 'inteira', 'Banana inteira', 100, 'banana-inteira.png'
);

SELECT pg_temp.assert_fails(
  $$INSERT INTO ingredient_variants (
      store_id, ingredient_id, variant_key, name, price_delta_cents
    ) VALUES (
      '10000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001',
      'rodela', 'Banana em rodelas', -1
    )$$,
  '23514', 'variante de ingrediente não pode ter preço adicional negativo'
);

SELECT pg_temp.assert_fails(
  $$INSERT INTO ingredient_variants (
      store_id, ingredient_id, variant_key, name
    ) VALUES (
      '10000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001',
      'Inteira', 'Banana Inteira Duplicada'
    )$$,
  '23514', 'chave de variante deve ser minúscula'
);

SELECT pg_temp.assert_fails(
  $$INSERT INTO ingredient_variants (
      store_id, ingredient_id, variant_key, name
    ) VALUES (
      '10000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000002',
      'rodela', 'Banana em rodelas'
    )$$,
  '23503', 'variante não pode usar ingrediente de outra loja'
);

SELECT pg_temp.assert_fails(
  $$INSERT INTO ingredient_variants (
      store_id, ingredient_id, variant_key, name
    ) VALUES (
      '10000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001',
      'inteira', 'Outra Banana'
    )$$,
  '23505', 'chave de variante é única por ingrediente'
);

SELECT pg_temp.assert_fails(
  $$INSERT INTO order_items (
      order_id, store_id, product_id, product_name, product_kind_snapshot,
      unit_base_price_cents, customizations_unit_total_cents, unit_total_cents,
      quantity, line_total_cents
    ) VALUES (
      '80000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002',
      '30000000-0000-0000-0000-000000000001', 'Cruzado', 'other', 100, 0, 100, 1, 100
    )$$,
  '23503', 'item de pedido não pode pertencer a outra loja'
);

SELECT pg_temp.assert_fails(
  $$INSERT INTO order_items (
      order_id, store_id, product_id, product_name, product_kind_snapshot,
      unit_base_price_cents, customizations_unit_total_cents, unit_total_cents,
      quantity, line_total_cents
    ) VALUES (
      '80000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
      '30000000-0000-0000-0000-000000000001', 'Total errado', 'other', 1000, 0, 1000, 2, 1000
    )$$,
  '23514', 'line_total deve ser unit_total * quantity'
);

SELECT pg_temp.assert_fails(
  $$INSERT INTO orders (
      order_code, store_id, customer_id, fulfillment_type, subtotal_cents,
      discount_cents, delivery_fee_cents, total_cents, store_snapshot, customer_snapshot
    ) VALUES (
      'TEST-BAD', '10000000-0000-0000-0000-000000000001',
      '00000000-0000-0000-0000-000000000001', 'pickup', 1000, 0, 0, 999,
      '{}'::jsonb, '{}'::jsonb
    )$$,
  '23514', 'total do pedido deve fechar com subtotal - desconto + taxa'
);

SELECT pg_temp.assert_fails(
  $$INSERT INTO orders (
      order_code, store_id, customer_id, fulfillment_type, subtotal_cents,
      discount_cents, delivery_fee_cents, total_cents, store_snapshot, customer_snapshot
    ) VALUES (
      'TEST-DISC', '10000000-0000-0000-0000-000000000001',
      '00000000-0000-0000-0000-000000000001', 'pickup', 100, 200, 0, 0,
      '{}'::jsonb, '{}'::jsonb
    )$$,
  '23514', 'desconto não pode superar subtotal'
);

SELECT pg_temp.assert_fails(
  $$INSERT INTO orders (
      order_code, store_id, customer_id, fulfillment_type, subtotal_cents,
      discount_cents, delivery_fee_cents, total_cents, store_snapshot, customer_snapshot
    ) VALUES (
      'TEST-DELIVERY', '10000000-0000-0000-0000-000000000001',
      '00000000-0000-0000-0000-000000000001', 'delivery', 100, 0, 0, 100,
      '{}'::jsonb, '{}'::jsonb
    )$$,
  '23514', 'pedido de entrega exige snapshot do endereço'
);

SELECT pg_temp.assert_fails(
  $$INSERT INTO coupons (store_id, code, discount_type, discount_value)
    VALUES ('10000000-0000-0000-0000-000000000001', 'INVALIDO', 'percentage', 10001)$$,
  '23514', 'percentual de cupom deve estar entre 1 e 10000'
);

SELECT pg_temp.assert_fails(
  $$INSERT INTO coupons (store_id, code, discount_type, discount_value)
    VALUES ('10000000-0000-0000-0000-000000000001', 'minusculo', 'fixed', 100)$$,
  '23514', 'código de cupom deve ser maiúsculo'
);

SELECT pg_temp.assert_fails(
  $$INSERT INTO reviews (order_id, store_id, customer_id, rating)
    VALUES ('80000000-0000-0000-0000-000000000001',
            '10000000-0000-0000-0000-000000000001',
            '00000000-0000-0000-0000-000000000001', 6)$$,
  '23514', 'avaliação deve ser de 1 a 5'
);

SELECT pg_temp.assert_fails(
  $$INSERT INTO customer_addresses (
      customer_id, recipient_name, postal_code, street, number, neighborhood, city, state, is_default
    ) VALUES (
      '00000000-0000-0000-0000-000000000001', 'Outro', '01001000', 'Rua B', '1', 'Sé', 'São Paulo', 'SP', true
    )$$,
  '23505', 'apenas um endereço padrão por cliente'
);

SELECT pg_temp.assert_fails(
  $$INSERT INTO carts (customer_id, store_id, status)
    VALUES ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'active'),
           ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'active')$$,
  '23505', 'apenas um carrinho ativo por cliente e loja'
);

SELECT pg_temp.assert_fails(
  $$INSERT INTO payment_events (provider, provider_event_id, event_type)
    VALUES ('sandbox', 'evt-1', 'payment.updated'), ('sandbox', 'evt-1', 'payment.updated')$$,
  '23505', 'evento de pagamento deve ser idempotente por provedor'
);

SELECT pg_temp.assert_fails(
  $$INSERT INTO subscriptions (store_id, plan_id, status)
    SELECT '10000000-0000-0000-0000-000000000001'::uuid, id, 'trialing'::subscription_status
    FROM subscription_plans WHERE slug = 'mensal'
    UNION ALL
    SELECT '10000000-0000-0000-0000-000000000001'::uuid, id, 'active'::subscription_status
    FROM subscription_plans WHERE slug = 'mensal'$$,
  '23505', 'apenas uma assinatura vigente por loja'
);

-- 4. Preservação do pedido (snapshot) e imutabilidade.
UPDATE product_sizes SET price_cents = 9999 WHERE id = '40000000-0000-0000-0000-000000000001';

DO $$
DECLARE
  v_unit bigint;
  v_line bigint;
BEGIN
  SELECT unit_base_price_cents, line_total_cents INTO v_unit, v_line
  FROM order_items WHERE id = '81000000-0000-0000-0000-000000000001';

  IF v_unit <> 2000 OR v_line <> 2000 THEN
    RAISE EXCEPTION 'FALHA [snapshot]: alteração de preço do produto mudou pedido antigo (% / %)', v_unit, v_line;
  END IF;
END;
$$;

SELECT pg_temp.assert_fails(
  $$UPDATE order_items SET unit_base_price_cents = 1 WHERE id = '81000000-0000-0000-0000-000000000001'$$,
  '55000', 'itens do pedido são imutáveis'
);

SELECT pg_temp.assert_fails(
  $$UPDATE order_item_customizations SET option_name_snapshot = 'Outro'
    WHERE id = '82000000-0000-0000-0000-000000000001'$$,
  '55000', 'personalizações do pedido são imutáveis'
);

SELECT pg_temp.assert_fails(
  $$UPDATE orders SET total_cents = 1 WHERE id = '80000000-0000-0000-0000-000000000001'$$,
  '55000', 'valor total do pedido é imutável'
);

SELECT pg_temp.assert_fails(
  $$UPDATE orders SET store_snapshot = '{"name":"Alterada"}'::jsonb
    WHERE id = '80000000-0000-0000-0000-000000000001'$$,
  '55000', 'snapshot da loja no pedido é imutável'
);

SELECT pg_temp.assert_fails(
  $$DELETE FROM orders WHERE id = '80000000-0000-0000-0000-000000000001'$$,
  '55000', 'pedidos não podem ser excluídos'
);

UPDATE orders SET status = 'preparing', customer_notes = 'Sem cebola'
WHERE id = '80000000-0000-0000-0000-000000000001';

INSERT INTO order_status_history (order_id, store_id, from_status, to_status)
VALUES ('80000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'received', 'preparing');

SELECT pg_temp.assert_fails(
  $$UPDATE order_status_history SET reason = 'alterado'
    WHERE order_id = '80000000-0000-0000-0000-000000000001'$$,
  '55000', 'histórico de estados é imutável'
);

INSERT INTO coupon_uses (coupon_id, store_id, customer_id, order_id, discount_cents)
VALUES ('a0000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
        '00000000-0000-0000-0000-000000000001', '80000000-0000-0000-0000-000000000001', 100);

SELECT pg_temp.assert_fails(
  $$UPDATE coupon_uses SET discount_cents = 999
    WHERE order_id = '80000000-0000-0000-0000-000000000001'$$,
  '55000', 'uso de cupom é imutável'
);

INSERT INTO audit_logs (action, entity_type, entity_id, result, reason)
VALUES ('teste.integridade', 'order', '80000000-0000-0000-0000-000000000001', 'denied', 'teste_motivo');

DO $$
BEGIN
  IF (SELECT result FROM audit_logs WHERE action = 'teste.integridade') <> 'denied' THEN
    RAISE EXCEPTION 'FALHA [auditoria]: result não foi persistido';
  END IF;
END;
$$;

SELECT pg_temp.assert_fails(
  $$INSERT INTO audit_logs (action, result) VALUES ('teste.invalido', 'outro')$$,
  '23514', 'resultado de auditoria inválido'
);

SELECT pg_temp.assert_fails(
  $$UPDATE audit_logs SET action = 'outra' WHERE action = 'teste.integridade'$$,
  '55000', 'auditoria é imutável'
);

SELECT pg_temp.assert_fails(
  $$DELETE FROM audit_logs WHERE action = 'teste.integridade'$$,
  '55000', 'auditoria não pode ser excluída'
);

-- 5. GPS somente durante entrega ativa e com entregador responsável.
INSERT INTO courier_locations (id, courier_id, delivery_id, store_id, location) VALUES
  ('f0000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001',
   '90000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
   ST_SetSRID(ST_MakePoint(-46.6350, -23.5520), 4326)::geography);

SELECT pg_temp.assert_fails(
  $$INSERT INTO courier_locations (courier_id, delivery_id, store_id, location) VALUES (
      '60000000-0000-0000-0000-000000000002', '90000000-0000-0000-0000-000000000001',
      '10000000-0000-0000-0000-000000000001',
      ST_SetSRID(ST_MakePoint(-46.6350, -23.5520), 4326)::geography)$$,
  '23514', 'entregador não responsável não pode enviar GPS'
);

UPDATE deliveries SET status = 'delivered' WHERE id = '90000000-0000-0000-0000-000000000001';

SELECT pg_temp.assert_fails(
  $$INSERT INTO courier_locations (courier_id, delivery_id, store_id, location) VALUES (
      '60000000-0000-0000-0000-000000000001', '90000000-0000-0000-0000-000000000001',
      '10000000-0000-0000-0000-000000000001',
      ST_SetSRID(ST_MakePoint(-46.6360, -23.5530), 4326)::geography)$$,
  '23514', 'GPS deve ser bloqueado após entrega finalizada'
);

UPDATE deliveries SET status = 'assigned' WHERE id = '90000000-0000-0000-0000-000000000001';

SELECT pg_temp.assert_fails(
  $$INSERT INTO courier_locations (courier_id, delivery_id, store_id, location) VALUES (
      '60000000-0000-0000-0000-000000000001', '90000000-0000-0000-0000-000000000001',
      '10000000-0000-0000-0000-000000000001',
      ST_SetSRID(ST_MakePoint(-46.6360, -23.5530), 4326)::geography)$$,
  '23514', 'GPS deve ser bloqueado antes do aceite da entrega'
);

UPDATE deliveries SET status = 'accepted' WHERE id = '90000000-0000-0000-0000-000000000001';

SELECT pg_temp.assert_fails(
  $$INSERT INTO courier_locations (courier_id, delivery_id, store_id, location) VALUES (
      '60000000-0000-0000-0000-000000000001', '90000000-0000-0000-0000-000000000001',
      '10000000-0000-0000-0000-000000000002',
      ST_SetSRID(ST_MakePoint(-46.6360, -23.5530), 4326)::geography)$$,
  '23503', 'GPS não pode ser associado a outra loja'
);

-- 6. PostGIS e updated_at.
DO $$
BEGIN
  IF NOT ST_Covers(
    (SELECT area FROM delivery_zones WHERE id = '11000000-0000-0000-0000-000000000001'),
    ST_SetSRID(ST_MakePoint(-46.6333, -23.5505), 4326)::geography
  ) THEN
    RAISE EXCEPTION 'FALHA [PostGIS]: ponto deveria estar coberto pela zona de entrega';
  END IF;
END;
$$;

INSERT INTO users (id, email, password_hash, full_name, updated_at)
VALUES ('00000000-0000-0000-0000-000000000005', 'trigger@teste.local', 'hash', 'Trigger', '2000-01-01');

UPDATE users SET full_name = 'Trigger Atualizado'
WHERE id = '00000000-0000-0000-0000-000000000005';

DO $$
BEGIN
  IF (SELECT updated_at FROM users WHERE id = '00000000-0000-0000-0000-000000000005') < now() - interval '1 minute' THEN
    RAISE EXCEPTION 'FALHA [trigger]: updated_at não foi atualizado';
  END IF;
END;
$$;

ROLLBACK;
