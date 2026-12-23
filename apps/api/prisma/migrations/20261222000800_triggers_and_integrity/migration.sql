-- Migration 008: triggers de integridade, imutabilidade de snapshots e proteção de GPS.
-- Checks, índices parciais e triggers complementam o schema Prisma (que não os representa).

-- Atualiza updated_at automaticamente em todas as tabelas que possuem a coluna.
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT table_name
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND column_name = 'updated_at'
      AND table_name <> 'pg_stat_statements'
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_set_updated_at ON %I', r.table_name);
    EXECUTE format(
      'CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_at()',
      r.table_name
    );
  END LOOP;
END;
$$;

-- Tabelas de histórico/snapshot são somente inserção.
CREATE OR REPLACE FUNCTION prevent_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'A tabela % é imutável (operação %)', TG_TABLE_NAME, TG_OP
    USING ERRCODE = '55000';
END;
$$;

CREATE TRIGGER trg_order_items_immutable
  BEFORE UPDATE OR DELETE ON order_items
  FOR EACH ROW EXECUTE FUNCTION prevent_mutation();

CREATE TRIGGER trg_order_item_customizations_immutable
  BEFORE UPDATE OR DELETE ON order_item_customizations
  FOR EACH ROW EXECUTE FUNCTION prevent_mutation();

CREATE TRIGGER trg_order_status_history_immutable
  BEFORE UPDATE OR DELETE ON order_status_history
  FOR EACH ROW EXECUTE FUNCTION prevent_mutation();

CREATE TRIGGER trg_delivery_status_history_immutable
  BEFORE UPDATE OR DELETE ON delivery_status_history
  FOR EACH ROW EXECUTE FUNCTION prevent_mutation();

CREATE TRIGGER trg_subscription_history_immutable
  BEFORE UPDATE OR DELETE ON subscription_history
  FOR EACH ROW EXECUTE FUNCTION prevent_mutation();

CREATE TRIGGER trg_coupon_uses_immutable
  BEFORE UPDATE OR DELETE ON coupon_uses
  FOR EACH ROW EXECUTE FUNCTION prevent_mutation();

CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION prevent_mutation();

-- Pedidos preservam valores, snapshots e vínculos; apenas campos de fluxo podem mudar.
CREATE OR REPLACE FUNCTION prevent_order_financial_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.id <> OLD.id
     OR NEW.order_code <> OLD.order_code
     OR NEW.store_id <> OLD.store_id
     OR NEW.customer_id <> OLD.customer_id
     OR NEW.fulfillment_type <> OLD.fulfillment_type
     OR NEW.customer_address_id IS DISTINCT FROM OLD.customer_address_id
     OR NEW.coupon_id IS DISTINCT FROM OLD.coupon_id
     OR NEW.coupon_code IS DISTINCT FROM OLD.coupon_code
     OR NEW.subtotal_cents <> OLD.subtotal_cents
     OR NEW.discount_cents <> OLD.discount_cents
     OR NEW.delivery_fee_cents <> OLD.delivery_fee_cents
     OR NEW.total_cents <> OLD.total_cents
     OR NEW.currency <> OLD.currency
     OR NEW.payment_method IS DISTINCT FROM OLD.payment_method
     OR NEW.store_snapshot IS DISTINCT FROM OLD.store_snapshot
     OR NEW.customer_snapshot IS DISTINCT FROM OLD.customer_snapshot
     OR NEW.delivery_address_snapshot IS DISTINCT FROM OLD.delivery_address_snapshot
  THEN
    RAISE EXCEPTION 'Valores, snapshots e vínculos do pedido são imutáveis após a criação'
      USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_orders_financial_immutable
  BEFORE UPDATE ON orders
  FOR EACH ROW EXECUTE FUNCTION prevent_order_financial_mutation();

CREATE TRIGGER trg_orders_no_delete
  BEFORE DELETE ON orders
  FOR EACH ROW EXECUTE FUNCTION prevent_mutation();

-- GPS do entregador somente durante entrega ativa e vinculado ao entregador designado.
CREATE OR REPLACE FUNCTION enforce_active_delivery_location()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  d deliveries%ROWTYPE;
BEGIN
  SELECT * INTO d
  FROM deliveries
  WHERE id = NEW.delivery_id
    AND store_id = NEW.store_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Entrega inexistente ou pertencente a outra loja' USING ERRCODE = '23503';
  END IF;

  IF d.courier_id IS NULL OR d.courier_id <> NEW.courier_id THEN
    RAISE EXCEPTION 'Entregador não é o responsável pela entrega informada' USING ERRCODE = '23514';
  END IF;

  IF d.status NOT IN ('accepted', 'picked_up', 'in_transit') THEN
    RAISE EXCEPTION 'Localização permitida somente durante entrega ativa (status atual: %)', d.status
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_courier_locations_active_delivery
  BEFORE INSERT OR UPDATE ON courier_locations
  FOR EACH ROW EXECUTE FUNCTION enforce_active_delivery_location();
