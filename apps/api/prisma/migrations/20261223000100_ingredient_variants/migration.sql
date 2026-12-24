-- Migration 013: variantes de ingredientes por loja (ex.: inteiro, pedaços, farelo).
-- Cada loja define preço adicional e disponibilidade das próprias variantes.
-- FKs compostas (id, store_id) impedem vínculo entre lojas diferentes.

CREATE TABLE ingredient_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  ingredient_id uuid NOT NULL,
  variant_key text NOT NULL,
  name text NOT NULL,
  price_delta_cents bigint NOT NULL DEFAULT 0,
  texture_file text,
  is_available boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ingredient_variants_key_lowercase_check CHECK (variant_key = lower(variant_key)),
  CONSTRAINT ingredient_variants_price_check CHECK (price_delta_cents >= 0),
  CONSTRAINT ingredient_variants_ingredient_key_unique UNIQUE (ingredient_id, variant_key),
  CONSTRAINT ingredient_variants_ingredient_name_unique UNIQUE (ingredient_id, name),
  CONSTRAINT ingredient_variants_id_store_unique UNIQUE (id, store_id),
  CONSTRAINT ingredient_variants_ingredient_same_store_fk
    FOREIGN KEY (ingredient_id, store_id)
    REFERENCES ingredients (id, store_id)
    ON DELETE CASCADE
);

CREATE INDEX ingredient_variants_ingredient_idx ON ingredient_variants (ingredient_id, sort_order);

CREATE TRIGGER trg_set_updated_at
  BEFORE UPDATE ON ingredient_variants
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
