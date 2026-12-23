-- Migration 006: recebedores, pagamentos de pedidos, eventos/webhooks, reembolsos,
-- planos, assinaturas de lojas, pagamentos de assinatura e histórico.
-- Nunca armazenar dados de cartão de crédito: apenas identificadores do provedor.

CREATE TABLE payment_recipients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_type recipient_owner_type NOT NULL,
  store_id uuid REFERENCES stores(id) ON DELETE RESTRICT,
  courier_id uuid REFERENCES courier_profiles(id) ON DELETE RESTRICT,
  provider text NOT NULL,
  provider_recipient_id text NOT NULL,
  holder_name text NOT NULL,
  holder_document_masked text,
  status recipient_status NOT NULL DEFAULT 'pending',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT payment_recipients_owner_check CHECK (
    (owner_type = 'store' AND store_id IS NOT NULL AND courier_id IS NULL)
    OR (owner_type = 'courier' AND courier_id IS NOT NULL AND store_id IS NULL)
    OR (owner_type = 'platform' AND store_id IS NULL AND courier_id IS NULL)
  ),
  CONSTRAINT payment_recipients_provider_unique UNIQUE (provider, provider_recipient_id)
);

CREATE INDEX payment_recipients_store_idx ON payment_recipients (store_id) WHERE store_id IS NOT NULL;
CREATE INDEX payment_recipients_courier_idx ON payment_recipients (courier_id) WHERE courier_id IS NOT NULL;

CREATE TABLE payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE RESTRICT,
  order_id uuid NOT NULL,
  customer_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  provider text NOT NULL,
  provider_payment_id text,
  method payment_method NOT NULL,
  status payment_status NOT NULL DEFAULT 'pending',
  amount_cents bigint NOT NULL,
  store_amount_cents bigint NOT NULL DEFAULT 0,
  delivery_fee_cents bigint NOT NULL DEFAULT 0,
  courier_amount_cents bigint NOT NULL DEFAULT 0,
  platform_fee_cents bigint NOT NULL DEFAULT 0,
  currency char(3) NOT NULL DEFAULT 'BRL',
  idempotency_key text,
  provider_metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  paid_at timestamptz,
  failed_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT payments_amount_check CHECK (amount_cents > 0),
  CONSTRAINT payments_split_check CHECK (
    store_amount_cents >= 0
    AND delivery_fee_cents >= 0
    AND courier_amount_cents >= 0
    AND platform_fee_cents >= 0
  ),
  CONSTRAINT payments_currency_upper_check CHECK (currency = upper(currency)),
  CONSTRAINT payments_id_store_unique UNIQUE (id, store_id),
  CONSTRAINT payments_order_same_store_fk
    FOREIGN KEY (order_id, store_id)
    REFERENCES orders (id, store_id)
    ON DELETE RESTRICT
);

CREATE UNIQUE INDEX payments_provider_payment_unique_idx
  ON payments (provider, provider_payment_id)
  WHERE provider_payment_id IS NOT NULL;
CREATE UNIQUE INDEX payments_customer_idempotency_unique_idx
  ON payments (customer_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;
CREATE INDEX payments_store_status_idx ON payments (store_id, status, created_at DESC);
CREATE INDEX payments_order_idx ON payments (order_id, created_at DESC);

CREATE TABLE refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id uuid NOT NULL,
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE RESTRICT,
  amount_cents bigint NOT NULL,
  reason text,
  status refund_status NOT NULL DEFAULT 'pending',
  provider_refund_id text UNIQUE,
  requested_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  processed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT refunds_amount_check CHECK (amount_cents > 0),
  CONSTRAINT refunds_payment_same_store_fk
    FOREIGN KEY (payment_id, store_id)
    REFERENCES payments (id, store_id)
    ON DELETE RESTRICT
);

CREATE INDEX refunds_payment_idx ON refunds (payment_id, created_at DESC);
CREATE INDEX refunds_store_idx ON refunds (store_id, status);

CREATE TABLE subscription_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  interval subscription_interval NOT NULL,
  price_cents bigint NOT NULL,
  trial_days integer NOT NULL DEFAULT 30,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT subscription_plans_price_check CHECK (price_cents > 0),
  CONSTRAINT subscription_plans_trial_check CHECK (trial_days >= 0),
  CONSTRAINT subscription_plans_slug_lowercase_check CHECK (slug = lower(slug))
);

CREATE TABLE subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE RESTRICT,
  plan_id uuid NOT NULL REFERENCES subscription_plans(id) ON DELETE RESTRICT,
  status subscription_status NOT NULL DEFAULT 'trialing',
  started_at timestamptz NOT NULL DEFAULT now(),
  trial_ends_at timestamptz,
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  cancelled_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT subscriptions_period_check CHECK (
    current_period_start IS NULL
    OR current_period_end IS NULL
    OR current_period_end > current_period_start
  ),
  CONSTRAINT subscriptions_trial_check CHECK (trial_ends_at IS NULL OR trial_ends_at >= started_at),
  CONSTRAINT subscriptions_id_store_unique UNIQUE (id, store_id)
);

CREATE UNIQUE INDEX subscriptions_one_current_per_store_idx
  ON subscriptions (store_id)
  WHERE status IN ('trialing', 'active', 'past_due');
CREATE INDEX subscriptions_store_status_idx ON subscriptions (store_id, status);
CREATE INDEX subscriptions_period_end_idx ON subscriptions (current_period_end) WHERE status IN ('trialing', 'active', 'past_due');

CREATE TABLE subscription_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id uuid NOT NULL,
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE RESTRICT,
  amount_cents bigint NOT NULL,
  status subscription_payment_status NOT NULL DEFAULT 'pending',
  provider text NOT NULL,
  provider_payment_id text,
  method payment_method,
  due_date date,
  paid_at timestamptz,
  failed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT subscription_payments_amount_check CHECK (amount_cents > 0),
  CONSTRAINT subscription_payments_subscription_same_store_fk
    FOREIGN KEY (subscription_id, store_id)
    REFERENCES subscriptions (id, store_id)
    ON DELETE RESTRICT
);

CREATE UNIQUE INDEX subscription_payments_provider_payment_unique_idx
  ON subscription_payments (provider, provider_payment_id)
  WHERE provider_payment_id IS NOT NULL;
CREATE INDEX subscription_payments_subscription_idx ON subscription_payments (subscription_id, created_at DESC);
CREATE INDEX subscription_payments_store_status_idx ON subscription_payments (store_id, status, due_date);

CREATE TABLE payment_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid REFERENCES stores(id) ON DELETE SET NULL,
  payment_id uuid REFERENCES payments(id) ON DELETE SET NULL,
  subscription_payment_id uuid REFERENCES subscription_payments(id) ON DELETE SET NULL,
  provider text NOT NULL,
  provider_event_id text NOT NULL,
  event_type text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  signature_valid boolean NOT NULL DEFAULT false,
  processing_status payment_event_status NOT NULL DEFAULT 'received',
  processed_at timestamptz,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT payment_events_provider_unique UNIQUE (provider, provider_event_id)
);

CREATE INDEX payment_events_payment_idx ON payment_events (payment_id) WHERE payment_id IS NOT NULL;
CREATE INDEX payment_events_subscription_payment_idx ON payment_events (subscription_payment_id) WHERE subscription_payment_id IS NOT NULL;
CREATE INDEX payment_events_status_idx ON payment_events (processing_status, created_at);
CREATE INDEX payment_events_store_idx ON payment_events (store_id) WHERE store_id IS NOT NULL;

CREATE TABLE subscription_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id uuid NOT NULL,
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE RESTRICT,
  from_status subscription_status,
  to_status subscription_status NOT NULL,
  from_plan_id uuid REFERENCES subscription_plans(id) ON DELETE RESTRICT,
  to_plan_id uuid REFERENCES subscription_plans(id) ON DELETE RESTRICT,
  changed_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  reason text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT subscription_history_subscription_same_store_fk
    FOREIGN KEY (subscription_id, store_id)
    REFERENCES subscriptions (id, store_id)
    ON DELETE RESTRICT
);

CREATE INDEX subscription_history_subscription_idx ON subscription_history (subscription_id, created_at DESC);
