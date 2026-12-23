-- Migration 007: notificações, preferências, avaliações, auditoria e registros administrativos.

CREATE TABLE notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  store_id uuid REFERENCES stores(id) ON DELETE SET NULL,
  order_id uuid REFERENCES orders(id) ON DELETE SET NULL,
  channel notification_channel NOT NULL DEFAULT 'in_app',
  type text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  status notification_status NOT NULL DEFAULT 'pending',
  sent_at timestamptz,
  read_at timestamptz,
  failed_reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX notifications_user_status_idx ON notifications (user_id, status, created_at DESC);
CREATE INDEX notifications_store_created_idx ON notifications (store_id, created_at DESC) WHERE store_id IS NOT NULL;
CREATE INDEX notifications_order_idx ON notifications (order_id) WHERE order_id IS NOT NULL;

CREATE TABLE notification_preferences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel notification_channel NOT NULL,
  event_type text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT notification_preferences_unique UNIQUE (user_id, channel, event_type)
);

CREATE TABLE reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE,
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE RESTRICT,
  customer_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  courier_id uuid REFERENCES courier_profiles(id) ON DELETE SET NULL,
  rating smallint NOT NULL,
  comment text,
  store_reply text,
  replied_at timestamptz,
  replied_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  status review_status NOT NULL DEFAULT 'published',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT reviews_rating_check CHECK (rating BETWEEN 1 AND 5),
  CONSTRAINT reviews_order_store_unique UNIQUE (order_id, store_id),
  CONSTRAINT reviews_reply_check CHECK (
    (store_reply IS NULL AND replied_at IS NULL)
    OR (store_reply IS NOT NULL AND replied_at IS NOT NULL)
  ),
  CONSTRAINT reviews_order_same_store_fk
    FOREIGN KEY (order_id, store_id)
    REFERENCES orders (id, store_id)
    ON DELETE RESTRICT
);

CREATE INDEX reviews_store_status_idx ON reviews (store_id, status, created_at DESC);
CREATE INDEX reviews_customer_idx ON reviews (customer_id, created_at DESC);
CREATE INDEX reviews_courier_idx ON reviews (courier_id) WHERE courier_id IS NOT NULL;

CREATE TABLE audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  store_id uuid REFERENCES stores(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text,
  entity_id uuid,
  ip_address inet,
  user_agent text,
  before_data jsonb,
  after_data jsonb,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT audit_logs_action_not_blank_check CHECK (length(btrim(action)) > 0)
);

CREATE INDEX audit_logs_store_created_idx ON audit_logs (store_id, created_at DESC) WHERE store_id IS NOT NULL;
CREATE INDEX audit_logs_actor_created_idx ON audit_logs (actor_user_id, created_at DESC) WHERE actor_user_id IS NOT NULL;
CREATE INDEX audit_logs_entity_idx ON audit_logs (entity_type, entity_id, created_at DESC);

CREATE TABLE admin_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  store_id uuid REFERENCES stores(id) ON DELETE SET NULL,
  courier_id uuid REFERENCES courier_profiles(id) ON DELETE SET NULL,
  record_type admin_record_type NOT NULL DEFAULT 'other',
  title text NOT NULL,
  description text,
  decision text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX admin_records_store_idx ON admin_records (store_id, created_at DESC) WHERE store_id IS NOT NULL;
CREATE INDEX admin_records_courier_idx ON admin_records (courier_id, created_at DESC) WHERE courier_id IS NOT NULL;
CREATE INDEX admin_records_admin_idx ON admin_records (admin_user_id, created_at DESC);
