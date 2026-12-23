-- Migration 002: usuários, perfis, permissões, sessões, consentimentos LGPD e clientes.

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  password_hash text NOT NULL,
  full_name text NOT NULL,
  phone text,
  status user_status NOT NULL DEFAULT 'active',
  email_verified_at timestamptz,
  phone_verified_at timestamptz,
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT users_email_unique UNIQUE (email),
  CONSTRAINT users_email_lowercase_check CHECK (email = lower(email)),
  CONSTRAINT users_email_not_blank_check CHECK (length(btrim(email)) > 0),
  CONSTRAINT users_full_name_not_blank_check CHECK (length(btrim(full_name)) > 0)
);

CREATE INDEX users_status_idx ON users (status);
CREATE INDEX users_deleted_at_idx ON users (deleted_at);

CREATE TABLE roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  description text,
  is_system boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT roles_slug_lowercase_check CHECK (slug = lower(slug))
);

CREATE TABLE permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT permissions_slug_lowercase_check CHECK (slug = lower(slug))
);

CREATE TABLE role_permissions (
  role_id uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id uuid NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE user_roles (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_id uuid NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
  granted_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, role_id)
);

CREATE INDEX user_roles_role_id_idx ON user_roles (role_id);

CREATE TABLE user_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  refresh_token_hash text NOT NULL UNIQUE,
  family_id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_agent text,
  ip_address inet,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX user_sessions_user_id_idx ON user_sessions (user_id, expires_at DESC);
CREATE INDEX user_sessions_family_id_idx ON user_sessions (family_id);

CREATE TABLE password_reset_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX password_reset_tokens_user_id_idx ON password_reset_tokens (user_id, expires_at DESC);

CREATE TABLE consents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type consent_type NOT NULL,
  document_version text NOT NULL,
  granted boolean NOT NULL,
  granted_at timestamptz,
  revoked_at timestamptz,
  ip_address inet,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT consents_granted_dates_check CHECK (
    (granted AND granted_at IS NOT NULL AND revoked_at IS NULL)
    OR (NOT granted AND revoked_at IS NOT NULL)
  )
);

CREATE INDEX consents_user_id_type_idx ON consents (user_id, type, created_at DESC);

CREATE TABLE data_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type data_request_type NOT NULL,
  status data_request_status NOT NULL DEFAULT 'pending',
  description text,
  response_notes text,
  requested_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolved_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT data_requests_resolved_check CHECK (
    (status IN ('completed', 'rejected') AND resolved_at IS NOT NULL)
    OR (status IN ('pending', 'in_progress'))
  )
);

CREATE INDEX data_requests_user_id_idx ON data_requests (user_id, created_at DESC);
CREATE INDEX data_requests_status_idx ON data_requests (status, requested_at);

CREATE TABLE customer_profiles (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  birth_date date,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE customer_preferences (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  preferred_payment_method payment_method,
  language text NOT NULL DEFAULT 'pt-BR',
  receive_email_notifications boolean NOT NULL DEFAULT true,
  receive_push_notifications boolean NOT NULL DEFAULT true,
  receive_whatsapp_notifications boolean NOT NULL DEFAULT false,
  dietary_preferences text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE customer_addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label text,
  recipient_name text NOT NULL,
  phone text,
  postal_code text NOT NULL,
  street text NOT NULL,
  number text NOT NULL,
  complement text,
  neighborhood text NOT NULL,
  city text NOT NULL,
  state char(2) NOT NULL,
  country char(2) NOT NULL DEFAULT 'BR',
  reference_point text,
  location geography(Point, 4326),
  is_default boolean NOT NULL DEFAULT false,
  is_favorite boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT customer_addresses_postal_code_not_blank_check CHECK (length(btrim(postal_code)) > 0),
  CONSTRAINT customer_addresses_street_not_blank_check CHECK (length(btrim(street)) > 0),
  CONSTRAINT customer_addresses_state_upper_check CHECK (state = upper(state)),
  CONSTRAINT customer_addresses_country_upper_check CHECK (country = upper(country))
);

CREATE INDEX customer_addresses_customer_id_idx ON customer_addresses (customer_id) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX customer_addresses_one_default_per_customer_idx
  ON customer_addresses (customer_id)
  WHERE is_default AND deleted_at IS NULL;
CREATE INDEX customer_addresses_location_gist_idx ON customer_addresses USING GIST (location);
