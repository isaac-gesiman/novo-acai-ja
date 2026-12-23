-- Migration 004: catálogo por loja, ingredientes, personalizador e favoritos de produtos.
-- Todas as tabelas de catálogo carregam store_id e usam FKs compostas (id, store_id)
-- para impedir referências cruzadas entre lojas.

CREATE TABLE ingredient_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  description text,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ingredient_categories_slug_lowercase_check CHECK (slug = lower(slug))
);

CREATE TABLE product_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  name text NOT NULL,
  slug text NOT NULL,
  description text,
  image_url text,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT product_categories_slug_lowercase_check CHECK (slug = lower(slug)),
  CONSTRAINT product_categories_id_store_unique UNIQUE (id, store_id)
);

CREATE UNIQUE INDEX product_categories_store_slug_unique_idx
  ON product_categories (store_id, slug)
  WHERE deleted_at IS NULL;
CREATE INDEX product_categories_store_idx ON product_categories (store_id, sort_order) WHERE deleted_at IS NULL;

CREATE TABLE ingredients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES ingredient_categories(id) ON DELETE RESTRICT,
  name text NOT NULL,
  slug text NOT NULL,
  description text,
  image_url text,
  allergens text[] NOT NULL DEFAULT ARRAY[]::text[],
  is_active boolean NOT NULL DEFAULT true,
  is_available boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT ingredients_slug_lowercase_check CHECK (slug = lower(slug)),
  CONSTRAINT ingredients_id_store_unique UNIQUE (id, store_id)
);

CREATE UNIQUE INDEX ingredients_store_slug_unique_idx
  ON ingredients (store_id, slug)
  WHERE deleted_at IS NULL;
CREATE INDEX ingredients_store_category_idx ON ingredients (store_id, category_id, sort_order) WHERE deleted_at IS NULL;

CREATE TABLE products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  category_id uuid,
  name text NOT NULL,
  slug text NOT NULL,
  description text,
  product_kind product_kind NOT NULL DEFAULT 'other',
  straw_policy straw_policy NOT NULL DEFAULT 'never',
  mix_style mix_style NOT NULL DEFAULT 'not_applicable',
  base_price_cents bigint NOT NULL DEFAULT 0,
  requires_customizer boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  is_available boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT products_base_price_check CHECK (base_price_cents >= 0),
  CONSTRAINT products_slug_lowercase_check CHECK (slug = lower(slug)),
  CONSTRAINT products_acai_straw_check CHECK (
    product_kind <> 'acai_tradicional' OR straw_policy = 'never'
  ),
  CONSTRAINT products_vitamina_rules_check CHECK (
    product_kind <> 'vitamina' OR (straw_policy = 'required' AND mix_style = 'homogeneous')
  ),
  CONSTRAINT products_id_store_unique UNIQUE (id, store_id),
  CONSTRAINT products_category_same_store_fk
    FOREIGN KEY (category_id, store_id)
    REFERENCES product_categories (id, store_id)
    ON DELETE RESTRICT
);

CREATE UNIQUE INDEX products_store_slug_unique_idx
  ON products (store_id, slug)
  WHERE deleted_at IS NULL;
CREATE INDEX products_store_active_idx ON products (store_id, is_active, is_available) WHERE deleted_at IS NULL;
CREATE INDEX products_store_category_idx ON products (store_id, category_id, sort_order) WHERE deleted_at IS NULL;

CREATE TABLE product_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL,
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  url text NOT NULL,
  alt_text text,
  sort_order integer NOT NULL DEFAULT 0,
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT product_images_product_same_store_fk
    FOREIGN KEY (product_id, store_id)
    REFERENCES products (id, store_id)
    ON DELETE CASCADE
);

CREATE INDEX product_images_product_idx ON product_images (product_id, sort_order);
CREATE UNIQUE INDEX product_images_one_primary_per_product_idx
  ON product_images (product_id)
  WHERE is_primary;

CREATE TABLE product_sizes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL,
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  name text NOT NULL,
  volume_ml integer NOT NULL,
  price_cents bigint NOT NULL,
  compare_at_price_cents bigint,
  is_default boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT product_sizes_volume_check CHECK (volume_ml > 0),
  CONSTRAINT product_sizes_price_check CHECK (price_cents >= 0),
  CONSTRAINT product_sizes_compare_price_check CHECK (compare_at_price_cents IS NULL OR compare_at_price_cents >= 0),
  CONSTRAINT product_sizes_product_name_unique UNIQUE (product_id, name),
  CONSTRAINT product_sizes_id_store_unique UNIQUE (id, store_id),
  CONSTRAINT product_sizes_product_same_store_fk
    FOREIGN KEY (product_id, store_id)
    REFERENCES products (id, store_id)
    ON DELETE CASCADE
);

CREATE INDEX product_sizes_product_idx ON product_sizes (product_id, sort_order);
CREATE UNIQUE INDEX product_sizes_one_default_per_product_idx
  ON product_sizes (product_id)
  WHERE is_default AND is_active;

CREATE TABLE product_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL,
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  name text NOT NULL,
  sku text,
  price_delta_cents bigint NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT product_variants_product_name_unique UNIQUE (product_id, name),
  CONSTRAINT product_variants_id_store_unique UNIQUE (id, store_id),
  CONSTRAINT product_variants_product_same_store_fk
    FOREIGN KEY (product_id, store_id)
    REFERENCES products (id, store_id)
    ON DELETE CASCADE
);

CREATE INDEX product_variants_product_idx ON product_variants (product_id, sort_order);

CREATE TABLE product_ingredients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL,
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  ingredient_id uuid NOT NULL,
  is_default boolean NOT NULL DEFAULT false,
  is_available boolean NOT NULL DEFAULT true,
  extra_price_cents bigint NOT NULL DEFAULT 0,
  max_quantity smallint NOT NULL DEFAULT 1,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT product_ingredients_extra_price_check CHECK (extra_price_cents >= 0),
  CONSTRAINT product_ingredients_max_quantity_check CHECK (max_quantity > 0),
  CONSTRAINT product_ingredients_unique UNIQUE (product_id, ingredient_id),
  CONSTRAINT product_ingredients_product_same_store_fk
    FOREIGN KEY (product_id, store_id)
    REFERENCES products (id, store_id)
    ON DELETE CASCADE,
  CONSTRAINT product_ingredients_ingredient_same_store_fk
    FOREIGN KEY (ingredient_id, store_id)
    REFERENCES ingredients (id, store_id)
    ON DELETE RESTRICT
);

CREATE INDEX product_ingredients_store_idx ON product_ingredients (store_id, ingredient_id);

CREATE TABLE customization_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT customization_steps_store_name_unique UNIQUE (store_id, name),
  CONSTRAINT customization_steps_id_store_unique UNIQUE (id, store_id)
);

CREATE INDEX customization_steps_store_idx ON customization_steps (store_id, sort_order);

CREATE TABLE customization_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  step_id uuid NOT NULL,
  name text NOT NULL,
  slug text NOT NULL,
  description text,
  selection_type selection_type NOT NULL DEFAULT 'multiple',
  min_selections integer NOT NULL DEFAULT 0,
  max_selections integer,
  is_required boolean NOT NULL DEFAULT false,
  allow_quantity boolean NOT NULL DEFAULT false,
  min_quantity_per_option smallint NOT NULL DEFAULT 1,
  max_quantity_per_option smallint NOT NULL DEFAULT 1,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT customization_groups_min_check CHECK (min_selections >= 0),
  CONSTRAINT customization_groups_max_check CHECK (max_selections IS NULL OR max_selections > 0),
  CONSTRAINT customization_groups_range_check CHECK (max_selections IS NULL OR max_selections >= min_selections),
  CONSTRAINT customization_groups_single_check CHECK (selection_type <> 'single' OR max_selections = 1),
  CONSTRAINT customization_groups_required_check CHECK (NOT is_required OR min_selections >= 1),
  CONSTRAINT customization_groups_quantity_check CHECK (
    min_quantity_per_option > 0
    AND max_quantity_per_option >= min_quantity_per_option
    AND (allow_quantity OR max_quantity_per_option = 1)
  ),
  CONSTRAINT customization_groups_slug_lowercase_check CHECK (slug = lower(slug)),
  CONSTRAINT customization_groups_store_slug_unique UNIQUE (store_id, slug),
  CONSTRAINT customization_groups_id_store_unique UNIQUE (id, store_id),
  CONSTRAINT customization_groups_step_same_store_fk
    FOREIGN KEY (step_id, store_id)
    REFERENCES customization_steps (id, store_id)
    ON DELETE RESTRICT
);

CREATE INDEX customization_groups_store_step_idx ON customization_groups (store_id, step_id, sort_order);

CREATE TABLE customization_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  group_id uuid NOT NULL,
  ingredient_id uuid,
  name text NOT NULL,
  description text,
  image_url text,
  price_delta_cents bigint NOT NULL DEFAULT 0,
  portion_ml integer,
  max_quantity smallint NOT NULL DEFAULT 1,
  is_default boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT customization_options_price_check CHECK (price_delta_cents >= 0),
  CONSTRAINT customization_options_portion_check CHECK (portion_ml IS NULL OR portion_ml > 0),
  CONSTRAINT customization_options_max_quantity_check CHECK (max_quantity > 0),
  CONSTRAINT customization_options_group_name_unique UNIQUE (group_id, name),
  CONSTRAINT customization_options_id_store_unique UNIQUE (id, store_id),
  CONSTRAINT customization_options_group_same_store_fk
    FOREIGN KEY (group_id, store_id)
    REFERENCES customization_groups (id, store_id)
    ON DELETE CASCADE,
  CONSTRAINT customization_options_ingredient_same_store_fk
    FOREIGN KEY (ingredient_id, store_id)
    REFERENCES ingredients (id, store_id)
    ON DELETE RESTRICT
);

CREATE INDEX customization_options_group_idx ON customization_options (group_id, sort_order);
CREATE INDEX customization_options_ingredient_idx ON customization_options (store_id, ingredient_id);

CREATE TABLE product_customization_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL,
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  customization_group_id uuid NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT product_customization_groups_unique UNIQUE (product_id, customization_group_id),
  CONSTRAINT product_customization_groups_product_same_store_fk
    FOREIGN KEY (product_id, store_id)
    REFERENCES products (id, store_id)
    ON DELETE CASCADE,
  CONSTRAINT product_customization_groups_group_same_store_fk
    FOREIGN KEY (customization_group_id, store_id)
    REFERENCES customization_groups (id, store_id)
    ON DELETE CASCADE
);

CREATE INDEX product_customization_groups_product_idx ON product_customization_groups (product_id, sort_order);

CREATE TABLE product_size_customization_limits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_size_id uuid NOT NULL,
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  customization_group_id uuid NOT NULL,
  min_selections integer,
  max_selections integer,
  is_available boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT product_size_limits_min_check CHECK (min_selections IS NULL OR min_selections >= 0),
  CONSTRAINT product_size_limits_max_check CHECK (max_selections IS NULL OR max_selections > 0),
  CONSTRAINT product_size_limits_range_check CHECK (
    min_selections IS NULL OR max_selections IS NULL OR max_selections >= min_selections
  ),
  CONSTRAINT product_size_limits_unique UNIQUE (product_size_id, customization_group_id),
  CONSTRAINT product_size_limits_size_same_store_fk
    FOREIGN KEY (product_size_id, store_id)
    REFERENCES product_sizes (id, store_id)
    ON DELETE CASCADE,
  CONSTRAINT product_size_limits_group_same_store_fk
    FOREIGN KEY (customization_group_id, store_id)
    REFERENCES customization_groups (id, store_id)
    ON DELETE CASCADE
);

CREATE TABLE customer_favorite_products (
  customer_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  product_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (customer_id, product_id),
  CONSTRAINT customer_favorite_products_product_same_store_fk
    FOREIGN KEY (product_id, store_id)
    REFERENCES products (id, store_id)
    ON DELETE CASCADE
);

CREATE INDEX customer_favorite_products_store_idx ON customer_favorite_products (store_id);
