-- Migration 003: lojas, funcionários/permissões, contas financeiras, entregadores e vínculos.

CREATE TYPE store_courier_status AS ENUM ('active', 'suspended', 'removed');

CREATE TABLE stores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  name text NOT NULL,
  legal_name text NOT NULL,
  document_type document_type NOT NULL,
  document_number text NOT NULL,
  phone text,
  email text,
  description text,
  slug text NOT NULL UNIQUE,
  logo_url text,
  cover_url text,
  status store_status NOT NULL DEFAULT 'pending',
  is_enabled boolean NOT NULL DEFAULT false,
  timezone text NOT NULL DEFAULT 'America/Sao_Paulo',
  approved_at timestamptz,
  approved_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  rejection_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT stores_name_not_blank_check CHECK (length(btrim(name)) > 0),
  CONSTRAINT stores_legal_name_not_blank_check CHECK (length(btrim(legal_name)) > 0),
  CONSTRAINT stores_document_number_digits_check CHECK (document_number ~ '^[0-9]+$'),
  CONSTRAINT stores_slug_lowercase_check CHECK (slug = lower(slug)),
  CONSTRAINT stores_approved_fields_check CHECK (
    (status = 'approved' AND approved_at IS NOT NULL)
    OR status <> 'approved'
  )
);

CREATE UNIQUE INDEX stores_document_unique_idx ON stores (document_type, document_number) WHERE deleted_at IS NULL;
CREATE INDEX stores_owner_user_id_idx ON stores (owner_user_id);
CREATE INDEX stores_status_enabled_idx ON stores (status, is_enabled) WHERE deleted_at IS NULL;

CREATE TABLE store_registration_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  applicant_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  store_name text NOT NULL,
  legal_name text NOT NULL,
  document_type document_type NOT NULL,
  document_number text NOT NULL,
  phone text,
  email text,
  postal_code text,
  street text,
  number text,
  complement text,
  neighborhood text,
  city text,
  state char(2),
  location geography(Point, 4326),
  status registration_request_status NOT NULL DEFAULT 'pending',
  reviewed_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  rejection_reason text,
  resulting_store_id uuid REFERENCES stores(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT store_registration_requests_document_digits_check CHECK (document_number ~ '^[0-9]+$'),
  CONSTRAINT store_registration_requests_review_check CHECK (
    (status IN ('approved', 'rejected') AND reviewed_at IS NOT NULL)
    OR status IN ('pending', 'withdrawn')
  )
);

CREATE INDEX store_registration_requests_applicant_idx ON store_registration_requests (applicant_user_id, created_at DESC);
CREATE INDEX store_registration_requests_status_idx ON store_registration_requests (status, created_at);

CREATE TABLE store_addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  label text,
  postal_code text NOT NULL,
  street text NOT NULL,
  number text NOT NULL,
  complement text,
  neighborhood text NOT NULL,
  city text NOT NULL,
  state char(2) NOT NULL,
  country char(2) NOT NULL DEFAULT 'BR',
  location geography(Point, 4326) NOT NULL,
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT store_addresses_state_upper_check CHECK (state = upper(state)),
  CONSTRAINT store_addresses_country_upper_check CHECK (country = upper(country))
);

CREATE INDEX store_addresses_store_id_idx ON store_addresses (store_id);
CREATE UNIQUE INDEX store_addresses_one_primary_per_store_idx
  ON store_addresses (store_id)
  WHERE is_primary;
CREATE INDEX store_addresses_location_gist_idx ON store_addresses USING GIST (location);

CREATE TABLE store_settings (
  store_id uuid PRIMARY KEY REFERENCES stores(id) ON DELETE CASCADE,
  accepts_delivery boolean NOT NULL DEFAULT true,
  accepts_pickup boolean NOT NULL DEFAULT false,
  default_delivery_fee_cents bigint NOT NULL DEFAULT 0,
  minimum_order_cents bigint NOT NULL DEFAULT 0,
  estimated_prep_minutes integer,
  max_active_orders integer,
  auto_accept_orders boolean NOT NULL DEFAULT false,
  accepted_payment_methods payment_method[] NOT NULL DEFAULT ARRAY['pix', 'credit_card', 'debit_card']::payment_method[],
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT store_settings_delivery_fee_check CHECK (default_delivery_fee_cents >= 0),
  CONSTRAINT store_settings_minimum_order_check CHECK (minimum_order_cents >= 0),
  CONSTRAINT store_settings_prep_minutes_check CHECK (estimated_prep_minutes IS NULL OR estimated_prep_minutes >= 0),
  CONSTRAINT store_settings_max_active_orders_check CHECK (max_active_orders IS NULL OR max_active_orders > 0)
);

CREATE TABLE store_opening_hours (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  day_of_week smallint NOT NULL,
  opens_at time,
  closes_at time,
  is_closed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT store_opening_hours_day_check CHECK (day_of_week BETWEEN 0 AND 6),
  CONSTRAINT store_opening_hours_times_check CHECK (
    (is_closed AND opens_at IS NULL AND closes_at IS NULL)
    OR (NOT is_closed AND opens_at IS NOT NULL AND closes_at IS NOT NULL AND opens_at <> closes_at)
  )
);

CREATE INDEX store_opening_hours_store_day_idx ON store_opening_hours (store_id, day_of_week);
CREATE UNIQUE INDEX store_opening_hours_closed_day_unique_idx
  ON store_opening_hours (store_id, day_of_week)
  WHERE is_closed;

CREATE TABLE store_special_hours (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  date date NOT NULL,
  opens_at time,
  closes_at time,
  is_closed boolean NOT NULL DEFAULT false,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT store_special_hours_times_check CHECK (
    (is_closed AND opens_at IS NULL AND closes_at IS NULL)
    OR (NOT is_closed AND opens_at IS NOT NULL AND closes_at IS NOT NULL AND opens_at <> closes_at)
  )
);

CREATE INDEX store_special_hours_store_date_idx ON store_special_hours (store_id, date);

CREATE TABLE store_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  slug text NOT NULL,
  name text NOT NULL,
  is_system boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT store_roles_slug_lowercase_check CHECK (slug = lower(slug)),
  CONSTRAINT store_roles_store_slug_unique UNIQUE (store_id, slug),
  CONSTRAINT store_roles_id_store_unique UNIQUE (id, store_id)
);

CREATE TABLE store_role_permissions (
  store_role_id uuid NOT NULL REFERENCES store_roles(id) ON DELETE CASCADE,
  permission_id uuid NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (store_role_id, permission_id)
);

CREATE TABLE store_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  store_role_id uuid NOT NULL,
  status store_member_status NOT NULL DEFAULT 'invited',
  invited_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  joined_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT store_members_store_user_unique UNIQUE (store_id, user_id),
  CONSTRAINT store_members_role_same_store_fk
    FOREIGN KEY (store_role_id, store_id)
    REFERENCES store_roles (id, store_id)
    ON DELETE RESTRICT
);

CREATE INDEX store_members_user_id_idx ON store_members (user_id);
CREATE INDEX store_members_store_status_idx ON store_members (store_id, status);

CREATE TABLE store_approval_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid REFERENCES stores(id) ON DELETE CASCADE,
  registration_request_id uuid REFERENCES store_registration_requests(id) ON DELETE CASCADE,
  from_status store_status,
  to_status store_status NOT NULL,
  changed_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  reason text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT store_approval_history_target_check CHECK (store_id IS NOT NULL OR registration_request_id IS NOT NULL)
);

CREATE INDEX store_approval_history_store_idx ON store_approval_history (store_id, created_at DESC);
CREATE INDEX store_approval_history_request_idx ON store_approval_history (registration_request_id, created_at DESC);

CREATE TABLE store_financial_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  provider text NOT NULL,
  provider_recipient_id text NOT NULL,
  holder_name text NOT NULL,
  holder_document_masked text,
  account_type text,
  status recipient_status NOT NULL DEFAULT 'pending',
  is_default boolean NOT NULL DEFAULT false,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT store_financial_accounts_unique UNIQUE (store_id, provider, provider_recipient_id)
);

CREATE INDEX store_financial_accounts_store_idx ON store_financial_accounts (store_id);
CREATE UNIQUE INDEX store_financial_accounts_one_default_idx
  ON store_financial_accounts (store_id)
  WHERE is_default;

CREATE TABLE customer_favorite_stores (
  customer_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (customer_id, store_id)
);

CREATE INDEX customer_favorite_stores_store_id_idx ON customer_favorite_stores (store_id);

CREATE TABLE courier_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES users(id) ON DELETE RESTRICT,
  cpf text,
  cnh_number text NOT NULL,
  cnh_category text NOT NULL,
  cnh_valid_until date,
  status courier_status NOT NULL DEFAULT 'pending',
  is_available boolean NOT NULL DEFAULT false,
  is_online boolean NOT NULL DEFAULT false,
  last_seen_at timestamptz,
  approved_at timestamptz,
  approved_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  rejection_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT courier_profiles_cpf_digits_check CHECK (cpf IS NULL OR cpf ~ '^[0-9]{11}$'),
  CONSTRAINT courier_profiles_cnh_not_blank_check CHECK (length(btrim(cnh_number)) > 0),
  CONSTRAINT courier_profiles_approved_fields_check CHECK (
    (status = 'approved' AND approved_at IS NOT NULL)
    OR status <> 'approved'
  )
);

CREATE UNIQUE INDEX courier_profiles_cpf_unique_idx ON courier_profiles (cpf) WHERE cpf IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX courier_profiles_status_available_idx ON courier_profiles (status, is_available, is_online) WHERE deleted_at IS NULL;

CREATE TABLE courier_registration_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  applicant_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  full_name text NOT NULL,
  phone text,
  cpf text,
  cnh_number text NOT NULL,
  cnh_category text NOT NULL,
  cnh_valid_until date,
  status registration_request_status NOT NULL DEFAULT 'pending',
  reviewed_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  rejection_reason text,
  resulting_courier_id uuid REFERENCES courier_profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT courier_registration_requests_cpf_digits_check CHECK (cpf IS NULL OR cpf ~ '^[0-9]{11}$'),
  CONSTRAINT courier_registration_requests_review_check CHECK (
    (status IN ('approved', 'rejected') AND reviewed_at IS NOT NULL)
    OR status IN ('pending', 'withdrawn')
  )
);

CREATE INDEX courier_registration_requests_applicant_idx ON courier_registration_requests (applicant_user_id, created_at DESC);
CREATE INDEX courier_registration_requests_status_idx ON courier_registration_requests (status, created_at);

CREATE TABLE courier_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  courier_id uuid REFERENCES courier_profiles(id) ON DELETE CASCADE,
  registration_request_id uuid REFERENCES courier_registration_requests(id) ON DELETE CASCADE,
  type courier_document_type NOT NULL,
  storage_key text NOT NULL UNIQUE,
  file_name text NOT NULL,
  mime_type text NOT NULL,
  size_bytes bigint,
  sha256 text,
  uploaded_at timestamptz NOT NULL DEFAULT now(),
  verified_at timestamptz,
  verified_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  expires_at timestamptz,
  retention_until timestamptz,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT courier_documents_owner_check CHECK (courier_id IS NOT NULL OR registration_request_id IS NOT NULL),
  CONSTRAINT courier_documents_size_check CHECK (size_bytes IS NULL OR size_bytes >= 0)
);

CREATE INDEX courier_documents_courier_idx ON courier_documents (courier_id) WHERE deleted_at IS NULL;
CREATE INDEX courier_documents_request_idx ON courier_documents (registration_request_id) WHERE deleted_at IS NULL;

CREATE TABLE courier_vehicles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  courier_id uuid NOT NULL REFERENCES courier_profiles(id) ON DELETE CASCADE,
  type courier_vehicle_type NOT NULL,
  brand text,
  model text,
  plate text,
  year smallint,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT courier_vehicles_year_check CHECK (year IS NULL OR year BETWEEN 1950 AND 2100)
);

CREATE INDEX courier_vehicles_courier_idx ON courier_vehicles (courier_id);
CREATE UNIQUE INDEX courier_vehicles_one_active_idx ON courier_vehicles (courier_id) WHERE is_active;

CREATE TABLE courier_payout_info (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  courier_id uuid NOT NULL REFERENCES courier_profiles(id) ON DELETE CASCADE,
  method payout_method NOT NULL,
  provider text,
  provider_recipient_id text,
  holder_name text NOT NULL,
  holder_document_masked text,
  pix_key_masked text,
  bank_name text,
  bank_agency_masked text,
  bank_account_masked text,
  status payout_status NOT NULL DEFAULT 'pending',
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX courier_payout_info_courier_idx ON courier_payout_info (courier_id);
CREATE UNIQUE INDEX courier_payout_info_one_default_idx ON courier_payout_info (courier_id) WHERE is_default;

CREATE TABLE courier_approval_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  courier_id uuid REFERENCES courier_profiles(id) ON DELETE CASCADE,
  registration_request_id uuid REFERENCES courier_registration_requests(id) ON DELETE CASCADE,
  from_status courier_status,
  to_status courier_status NOT NULL,
  changed_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  reason text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT courier_approval_history_target_check CHECK (courier_id IS NOT NULL OR registration_request_id IS NOT NULL)
);

CREATE INDEX courier_approval_history_courier_idx ON courier_approval_history (courier_id, created_at DESC);
CREATE INDEX courier_approval_history_request_idx ON courier_approval_history (registration_request_id, created_at DESC);

CREATE TABLE store_couriers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  courier_id uuid NOT NULL REFERENCES courier_profiles(id) ON DELETE CASCADE,
  status store_courier_status NOT NULL DEFAULT 'active',
  linked_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT store_couriers_store_courier_unique UNIQUE (store_id, courier_id)
);

CREATE INDEX store_couriers_courier_idx ON store_couriers (courier_id);
CREATE INDEX store_couriers_store_status_idx ON store_couriers (store_id, status);
