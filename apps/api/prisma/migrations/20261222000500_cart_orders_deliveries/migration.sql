-- Migration 005: regiões e taxas de entrega, campanhas/cupons, carrinho, pedidos,
-- histórico de estados, entregas, ofertas e localizações de entregadores.

CREATE TABLE delivery_zones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  area geography(MultiPolygon, 4326) NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT delivery_zones_id_store_unique UNIQUE (id, store_id)
);

CREATE INDEX delivery_zones_store_idx ON delivery_zones (store_id, is_active);
CREATE INDEX delivery_zones_area_gist_idx ON delivery_zones USING GIST (area);

CREATE TABLE delivery_fees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  delivery_zone_id uuid,
  name text NOT NULL,
  fee_cents bigint NOT NULL,
  min_distance_meters integer,
  max_distance_meters integer,
  min_order_value_cents bigint NOT NULL DEFAULT 0,
  priority integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT delivery_fees_fee_check CHECK (fee_cents >= 0),
  CONSTRAINT delivery_fees_min_order_check CHECK (min_order_value_cents >= 0),
  CONSTRAINT delivery_fees_distance_check CHECK (
    (min_distance_meters IS NULL OR min_distance_meters >= 0)
    AND (max_distance_meters IS NULL OR max_distance_meters >= 0)
    AND (min_distance_meters IS NULL OR max_distance_meters IS NULL OR max_distance_meters >= min_distance_meters)
  ),
  CONSTRAINT delivery_fees_zone_same_store_fk
    FOREIGN KEY (delivery_zone_id, store_id)
    REFERENCES delivery_zones (id, store_id)
    ON DELETE CASCADE
);

CREATE INDEX delivery_fees_store_idx ON delivery_fees (store_id, is_active, priority);
CREATE INDEX delivery_fees_zone_idx ON delivery_fees (delivery_zone_id);

CREATE TABLE campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid REFERENCES stores(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  type campaign_type NOT NULL DEFAULT 'promotion',
  starts_at timestamptz,
  ends_at timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT campaigns_period_check CHECK (starts_at IS NULL OR ends_at IS NULL OR ends_at > starts_at),
  CONSTRAINT campaigns_id_store_unique UNIQUE (id, store_id)
);

CREATE INDEX campaigns_store_idx ON campaigns (store_id, is_active, starts_at, ends_at);

CREATE TABLE coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  campaign_id uuid,
  code text NOT NULL,
  description text,
  discount_type discount_type NOT NULL,
  discount_value bigint NOT NULL,
  min_order_cents bigint NOT NULL DEFAULT 0,
  max_discount_cents bigint,
  max_uses integer,
  max_uses_per_customer integer,
  starts_at timestamptz,
  expires_at timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT coupons_code_uppercase_check CHECK (code = upper(code) AND length(btrim(code)) > 0),
  CONSTRAINT coupons_discount_value_check CHECK (
    (discount_type = 'fixed' AND discount_value > 0)
    OR (discount_type = 'percentage' AND discount_value BETWEEN 1 AND 10000)
  ),
  CONSTRAINT coupons_min_order_check CHECK (min_order_cents >= 0),
  CONSTRAINT coupons_max_discount_check CHECK (max_discount_cents IS NULL OR max_discount_cents >= 0),
  CONSTRAINT coupons_max_uses_check CHECK (max_uses IS NULL OR max_uses > 0),
  CONSTRAINT coupons_max_uses_per_customer_check CHECK (max_uses_per_customer IS NULL OR max_uses_per_customer > 0),
  CONSTRAINT coupons_period_check CHECK (starts_at IS NULL OR expires_at IS NULL OR expires_at > starts_at),
  CONSTRAINT coupons_id_store_unique UNIQUE (id, store_id),
  CONSTRAINT coupons_campaign_same_store_fk
    FOREIGN KEY (campaign_id, store_id)
    REFERENCES campaigns (id, store_id)
    ON DELETE RESTRICT
);

CREATE UNIQUE INDEX coupons_store_code_unique_idx
  ON coupons (store_id, code)
  WHERE deleted_at IS NULL;
CREATE INDEX coupons_store_active_idx ON coupons (store_id, is_active, expires_at) WHERE deleted_at IS NULL;

CREATE TABLE carts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  status cart_status NOT NULL DEFAULT 'active',
  fulfillment_type fulfillment_type NOT NULL DEFAULT 'delivery',
  customer_address_id uuid REFERENCES customer_addresses(id) ON DELETE SET NULL,
  coupon_id uuid,
  notes text,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT carts_id_store_unique UNIQUE (id, store_id),
  CONSTRAINT carts_coupon_same_store_fk
    FOREIGN KEY (coupon_id, store_id)
    REFERENCES coupons (id, store_id)
    ON DELETE RESTRICT
);

CREATE UNIQUE INDEX carts_one_active_per_customer_store_idx
  ON carts (customer_id, store_id)
  WHERE status = 'active';
CREATE INDEX carts_store_status_idx ON carts (store_id, status, updated_at DESC);

CREATE TABLE cart_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cart_id uuid NOT NULL,
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  product_id uuid NOT NULL,
  product_size_id uuid,
  product_variant_id uuid,
  quantity integer NOT NULL DEFAULT 1,
  unit_price_cents bigint NOT NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT cart_items_quantity_check CHECK (quantity > 0),
  CONSTRAINT cart_items_unit_price_check CHECK (unit_price_cents >= 0),
  CONSTRAINT cart_items_id_store_unique UNIQUE (id, store_id),
  CONSTRAINT cart_items_cart_same_store_fk
    FOREIGN KEY (cart_id, store_id)
    REFERENCES carts (id, store_id)
    ON DELETE CASCADE,
  CONSTRAINT cart_items_product_same_store_fk
    FOREIGN KEY (product_id, store_id)
    REFERENCES products (id, store_id)
    ON DELETE RESTRICT,
  CONSTRAINT cart_items_size_same_store_fk
    FOREIGN KEY (product_size_id, store_id)
    REFERENCES product_sizes (id, store_id)
    ON DELETE RESTRICT,
  CONSTRAINT cart_items_variant_same_store_fk
    FOREIGN KEY (product_variant_id, store_id)
    REFERENCES product_variants (id, store_id)
    ON DELETE RESTRICT
);

CREATE INDEX cart_items_cart_idx ON cart_items (cart_id);

CREATE TABLE cart_item_customizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cart_item_id uuid NOT NULL,
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  customization_group_id uuid,
  customization_option_id uuid,
  ingredient_id uuid,
  group_name text NOT NULL,
  option_name text NOT NULL,
  quantity integer NOT NULL DEFAULT 1,
  unit_price_delta_cents bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT cart_item_customizations_quantity_check CHECK (quantity > 0),
  CONSTRAINT cart_item_customizations_price_check CHECK (unit_price_delta_cents >= 0),
  CONSTRAINT cart_item_customizations_target_check CHECK (
    customization_option_id IS NOT NULL OR ingredient_id IS NOT NULL
  ),
  CONSTRAINT cart_item_customizations_item_same_store_fk
    FOREIGN KEY (cart_item_id, store_id)
    REFERENCES cart_items (id, store_id)
    ON DELETE CASCADE,
  CONSTRAINT cart_item_customizations_group_same_store_fk
    FOREIGN KEY (customization_group_id, store_id)
    REFERENCES customization_groups (id, store_id)
    ON DELETE RESTRICT,
  CONSTRAINT cart_item_customizations_option_same_store_fk
    FOREIGN KEY (customization_option_id, store_id)
    REFERENCES customization_options (id, store_id)
    ON DELETE RESTRICT,
  CONSTRAINT cart_item_customizations_ingredient_same_store_fk
    FOREIGN KEY (ingredient_id, store_id)
    REFERENCES ingredients (id, store_id)
    ON DELETE RESTRICT
);

CREATE INDEX cart_item_customizations_item_idx ON cart_item_customizations (cart_item_id);

CREATE TABLE orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_code text NOT NULL UNIQUE,
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE RESTRICT,
  customer_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  status order_status NOT NULL DEFAULT 'awaiting_payment',
  fulfillment_type fulfillment_type NOT NULL,
  payment_method payment_method,
  customer_address_id uuid REFERENCES customer_addresses(id) ON DELETE SET NULL,
  coupon_id uuid,
  coupon_code text,
  subtotal_cents bigint NOT NULL,
  discount_cents bigint NOT NULL DEFAULT 0,
  delivery_fee_cents bigint NOT NULL DEFAULT 0,
  total_cents bigint NOT NULL,
  currency char(3) NOT NULL DEFAULT 'BRL',
  customer_notes text,
  store_notes text,
  cancellation_reason text,
  cancelled_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  cancelled_at timestamptz,
  accepted_at timestamptz,
  ready_at timestamptz,
  dispatched_at timestamptz,
  delivered_at timestamptz,
  estimated_delivery_at timestamptz,
  timezone text NOT NULL DEFAULT 'America/Sao_Paulo',
  idempotency_key text,
  store_snapshot jsonb NOT NULL,
  customer_snapshot jsonb NOT NULL,
  delivery_address_snapshot jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT orders_subtotal_check CHECK (subtotal_cents >= 0),
  CONSTRAINT orders_discount_check CHECK (discount_cents >= 0 AND discount_cents <= subtotal_cents),
  CONSTRAINT orders_delivery_fee_check CHECK (delivery_fee_cents >= 0),
  CONSTRAINT orders_total_check CHECK (total_cents >= 0 AND total_cents = subtotal_cents - discount_cents + delivery_fee_cents),
  CONSTRAINT orders_currency_upper_check CHECK (currency = upper(currency)),
  CONSTRAINT orders_order_code_not_blank_check CHECK (length(btrim(order_code)) > 0),
  CONSTRAINT orders_delivery_address_check CHECK (
    fulfillment_type <> 'delivery' OR delivery_address_snapshot IS NOT NULL
  ),
  CONSTRAINT orders_id_store_unique UNIQUE (id, store_id),
  CONSTRAINT orders_coupon_same_store_fk
    FOREIGN KEY (coupon_id, store_id)
    REFERENCES coupons (id, store_id)
    ON DELETE RESTRICT
);

CREATE UNIQUE INDEX orders_customer_idempotency_unique_idx
  ON orders (customer_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;
CREATE INDEX orders_store_status_created_idx ON orders (store_id, status, created_at DESC);
CREATE INDEX orders_customer_created_idx ON orders (customer_id, created_at DESC);
CREATE INDEX orders_store_created_idx ON orders (store_id, created_at DESC);

CREATE TABLE order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL,
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE RESTRICT,
  product_id uuid,
  product_size_id uuid,
  product_variant_id uuid,
  product_name text NOT NULL,
  product_kind_snapshot text NOT NULL,
  size_name_snapshot text,
  volume_ml_snapshot integer,
  image_url_snapshot text,
  unit_base_price_cents bigint NOT NULL,
  customizations_unit_total_cents bigint NOT NULL DEFAULT 0,
  unit_total_cents bigint NOT NULL,
  quantity integer NOT NULL,
  line_total_cents bigint NOT NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT order_items_quantity_check CHECK (quantity > 0),
  CONSTRAINT order_items_volume_check CHECK (volume_ml_snapshot IS NULL OR volume_ml_snapshot > 0),
  CONSTRAINT order_items_prices_non_negative_check CHECK (
    unit_base_price_cents >= 0
    AND customizations_unit_total_cents >= 0
    AND unit_total_cents >= 0
    AND line_total_cents >= 0
  ),
  CONSTRAINT order_items_unit_total_check CHECK (unit_total_cents = unit_base_price_cents + customizations_unit_total_cents),
  CONSTRAINT order_items_line_total_check CHECK (line_total_cents = unit_total_cents * quantity),
  CONSTRAINT order_items_id_store_unique UNIQUE (id, store_id),
  CONSTRAINT order_items_order_same_store_fk
    FOREIGN KEY (order_id, store_id)
    REFERENCES orders (id, store_id)
    ON DELETE RESTRICT,
  CONSTRAINT order_items_product_same_store_fk
    FOREIGN KEY (product_id, store_id)
    REFERENCES products (id, store_id)
    ON DELETE RESTRICT,
  CONSTRAINT order_items_size_same_store_fk
    FOREIGN KEY (product_size_id, store_id)
    REFERENCES product_sizes (id, store_id)
    ON DELETE RESTRICT,
  CONSTRAINT order_items_variant_same_store_fk
    FOREIGN KEY (product_variant_id, store_id)
    REFERENCES product_variants (id, store_id)
    ON DELETE RESTRICT
);

CREATE INDEX order_items_order_idx ON order_items (order_id);
CREATE INDEX order_items_store_idx ON order_items (store_id);

CREATE TABLE order_item_customizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_item_id uuid NOT NULL,
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE RESTRICT,
  customization_group_id uuid,
  customization_option_id uuid,
  ingredient_id uuid,
  group_name_snapshot text NOT NULL,
  option_name_snapshot text NOT NULL,
  ingredient_name_snapshot text,
  quantity integer NOT NULL,
  unit_price_delta_cents bigint NOT NULL DEFAULT 0,
  total_price_delta_cents bigint NOT NULL,
  allergens_snapshot text[] NOT NULL DEFAULT ARRAY[]::text[],
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT order_item_customizations_quantity_check CHECK (quantity > 0),
  CONSTRAINT order_item_customizations_price_check CHECK (
    unit_price_delta_cents >= 0 AND total_price_delta_cents >= 0
  ),
  CONSTRAINT order_item_customizations_total_check CHECK (
    total_price_delta_cents = unit_price_delta_cents * quantity
  ),
  CONSTRAINT order_item_customizations_item_same_store_fk
    FOREIGN KEY (order_item_id, store_id)
    REFERENCES order_items (id, store_id)
    ON DELETE RESTRICT,
  CONSTRAINT order_item_customizations_group_same_store_fk
    FOREIGN KEY (customization_group_id, store_id)
    REFERENCES customization_groups (id, store_id)
    ON DELETE RESTRICT,
  CONSTRAINT order_item_customizations_option_same_store_fk
    FOREIGN KEY (customization_option_id, store_id)
    REFERENCES customization_options (id, store_id)
    ON DELETE RESTRICT,
  CONSTRAINT order_item_customizations_ingredient_same_store_fk
    FOREIGN KEY (ingredient_id, store_id)
    REFERENCES ingredients (id, store_id)
    ON DELETE RESTRICT
);

CREATE INDEX order_item_customizations_item_idx ON order_item_customizations (order_item_id);

CREATE TABLE order_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL,
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE RESTRICT,
  from_status order_status,
  to_status order_status NOT NULL,
  changed_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  reason text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT order_status_history_order_same_store_fk
    FOREIGN KEY (order_id, store_id)
    REFERENCES orders (id, store_id)
    ON DELETE RESTRICT
);

CREATE INDEX order_status_history_order_idx ON order_status_history (order_id, created_at);

CREATE TABLE coupon_uses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id uuid NOT NULL,
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE RESTRICT,
  customer_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  order_id uuid NOT NULL,
  discount_cents bigint NOT NULL,
  used_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT coupon_uses_discount_check CHECK (discount_cents >= 0),
  CONSTRAINT coupon_uses_order_unique UNIQUE (order_id),
  CONSTRAINT coupon_uses_order_store_unique UNIQUE (order_id, store_id),
  CONSTRAINT coupon_uses_coupon_same_store_fk
    FOREIGN KEY (coupon_id, store_id)
    REFERENCES coupons (id, store_id)
    ON DELETE RESTRICT,
  CONSTRAINT coupon_uses_order_same_store_fk
    FOREIGN KEY (order_id, store_id)
    REFERENCES orders (id, store_id)
    ON DELETE RESTRICT
);

CREATE INDEX coupon_uses_coupon_idx ON coupon_uses (coupon_id, used_at DESC);
CREATE INDEX coupon_uses_customer_idx ON coupon_uses (customer_id, coupon_id);

CREATE TABLE deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE,
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE RESTRICT,
  courier_id uuid REFERENCES courier_profiles(id) ON DELETE SET NULL,
  status delivery_status NOT NULL DEFAULT 'pending_assignment',
  pickup_location geography(Point, 4326),
  dropoff_location geography(Point, 4326),
  distance_meters integer,
  estimated_duration_seconds integer,
  delivery_fee_cents bigint NOT NULL DEFAULT 0,
  courier_amount_cents bigint NOT NULL DEFAULT 0,
  accepted_at timestamptz,
  picked_up_at timestamptz,
  delivered_at timestamptz,
  cancelled_at timestamptz,
  cancellation_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT deliveries_distance_check CHECK (distance_meters IS NULL OR distance_meters >= 0),
  CONSTRAINT deliveries_duration_check CHECK (estimated_duration_seconds IS NULL OR estimated_duration_seconds >= 0),
  CONSTRAINT deliveries_fee_check CHECK (delivery_fee_cents >= 0),
  CONSTRAINT deliveries_courier_amount_check CHECK (courier_amount_cents >= 0),
  CONSTRAINT deliveries_id_store_unique UNIQUE (id, store_id),
  CONSTRAINT deliveries_order_store_unique UNIQUE (order_id, store_id),
  CONSTRAINT deliveries_order_same_store_fk
    FOREIGN KEY (order_id, store_id)
    REFERENCES orders (id, store_id)
    ON DELETE RESTRICT
);

CREATE INDEX deliveries_store_status_idx ON deliveries (store_id, status, created_at DESC);
CREATE INDEX deliveries_courier_status_idx ON deliveries (courier_id, status) WHERE courier_id IS NOT NULL;
CREATE INDEX deliveries_pickup_gist_idx ON deliveries USING GIST (pickup_location);
CREATE INDEX deliveries_dropoff_gist_idx ON deliveries USING GIST (dropoff_location);

CREATE TABLE delivery_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_id uuid NOT NULL,
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE RESTRICT,
  courier_id uuid NOT NULL REFERENCES courier_profiles(id) ON DELETE RESTRICT,
  status delivery_assignment_status NOT NULL DEFAULT 'assigned',
  assigned_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT delivery_assignments_delivery_same_store_fk
    FOREIGN KEY (delivery_id, store_id)
    REFERENCES deliveries (id, store_id)
    ON DELETE CASCADE
);

CREATE INDEX delivery_assignments_delivery_idx ON delivery_assignments (delivery_id, created_at DESC);
CREATE INDEX delivery_assignments_courier_idx ON delivery_assignments (courier_id, status);
CREATE UNIQUE INDEX delivery_assignments_one_active_per_delivery_idx
  ON delivery_assignments (delivery_id)
  WHERE status IN ('assigned', 'accepted');

CREATE TABLE delivery_offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_id uuid NOT NULL,
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE RESTRICT,
  courier_id uuid NOT NULL REFERENCES courier_profiles(id) ON DELETE RESTRICT,
  status delivery_offer_status NOT NULL DEFAULT 'pending',
  offered_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  responded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT delivery_offers_expiry_check CHECK (expires_at IS NULL OR expires_at > offered_at),
  CONSTRAINT delivery_offers_delivery_same_store_fk
    FOREIGN KEY (delivery_id, store_id)
    REFERENCES deliveries (id, store_id)
    ON DELETE CASCADE
);

CREATE INDEX delivery_offers_delivery_idx ON delivery_offers (delivery_id, created_at DESC);
CREATE INDEX delivery_offers_courier_idx ON delivery_offers (courier_id, status, offered_at DESC);
CREATE UNIQUE INDEX delivery_offers_one_pending_per_courier_idx
  ON delivery_offers (delivery_id, courier_id)
  WHERE status = 'pending';

CREATE TABLE delivery_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_id uuid NOT NULL,
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE RESTRICT,
  from_status delivery_status,
  to_status delivery_status NOT NULL,
  changed_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  reason text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT delivery_status_history_delivery_same_store_fk
    FOREIGN KEY (delivery_id, store_id)
    REFERENCES deliveries (id, store_id)
    ON DELETE RESTRICT
);

CREATE INDEX delivery_status_history_delivery_idx ON delivery_status_history (delivery_id, created_at);

CREATE TABLE courier_locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  courier_id uuid NOT NULL REFERENCES courier_profiles(id) ON DELETE CASCADE,
  delivery_id uuid NOT NULL,
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  location geography(Point, 4326) NOT NULL,
  accuracy_meters numeric(8, 2),
  heading numeric(5, 2),
  speed_mps numeric(6, 2),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 days'),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT courier_locations_accuracy_check CHECK (accuracy_meters IS NULL OR accuracy_meters >= 0),
  CONSTRAINT courier_locations_speed_check CHECK (speed_mps IS NULL OR speed_mps >= 0),
  CONSTRAINT courier_locations_delivery_same_store_fk
    FOREIGN KEY (delivery_id, store_id)
    REFERENCES deliveries (id, store_id)
    ON DELETE CASCADE
);

CREATE INDEX courier_locations_courier_recorded_idx ON courier_locations (courier_id, recorded_at DESC);
CREATE INDEX courier_locations_delivery_recorded_idx ON courier_locations (delivery_id, recorded_at DESC);
CREATE INDEX courier_locations_location_gist_idx ON courier_locations USING GIST (location);
CREATE INDEX courier_locations_expires_at_idx ON courier_locations (expires_at);
