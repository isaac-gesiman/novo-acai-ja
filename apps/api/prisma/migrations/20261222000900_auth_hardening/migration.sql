-- Migration 009: endurecimento da autenticação e alinhamento dos perfis.
-- - Alinha os slugs dos papéis globais aos perfis da API (super_admin, store_admin, store_employee, courier, customer).
-- - Adiciona avatar e data da última alteração de senha ao usuário.
-- - Cria tokens de verificação para alteração de e-mail e registro de tentativas de login.

-- Alinhamento dos slugs dos papéis (idempotente em bancos que já receberam o seed antigo).
UPDATE roles SET slug = 'super_admin' WHERE slug = 'admin';
UPDATE roles SET slug = 'store_admin' WHERE slug = 'lojista';
UPDATE roles SET slug = 'store_employee' WHERE slug = 'funcionario';
UPDATE roles SET slug = 'courier' WHERE slug = 'entregador';
UPDATE roles SET slug = 'customer' WHERE slug = 'cliente';

ALTER TABLE users
  ADD COLUMN avatar_url text,
  ADD COLUMN password_changed_at timestamptz;

ALTER TABLE users
  ADD CONSTRAINT users_avatar_url_length_check
  CHECK (avatar_url IS NULL OR (length(btrim(avatar_url)) BETWEEN 1 AND 500));

CREATE TABLE email_change_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  new_email text NOT NULL,
  token_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT email_change_tokens_token_hash_unique UNIQUE (token_hash),
  CONSTRAINT email_change_tokens_new_email_lowercase_check CHECK (new_email = lower(new_email)),
  CONSTRAINT email_change_tokens_new_email_not_blank_check CHECK (length(btrim(new_email)) > 0)
);

CREATE INDEX email_change_tokens_user_id_idx
  ON email_change_tokens (user_id, expires_at DESC);

CREATE TABLE login_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  ip_address inet,
  success boolean NOT NULL DEFAULT false,
  attempted_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT login_attempts_email_lowercase_check CHECK (email = lower(email))
);

CREATE INDEX login_attempts_email_attempted_idx
  ON login_attempts (email, attempted_at DESC);

CREATE INDEX login_attempts_ip_attempted_idx
  ON login_attempts (ip_address, attempted_at DESC);
