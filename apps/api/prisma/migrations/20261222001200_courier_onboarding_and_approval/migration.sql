-- Migration 012: cadastro, documentação, modalidades, análise e disponibilidade de entregadores.

ALTER TYPE courier_status ADD VALUE IF NOT EXISTS 'under_review';

ALTER TABLE courier_profiles
  DROP CONSTRAINT IF EXISTS courier_profiles_cnh_not_blank_check,
  ALTER COLUMN cnh_number DROP NOT NULL,
  ALTER COLUMN cnh_category DROP NOT NULL,
  ADD COLUMN whatsapp text,
  ADD COLUMN birth_date date,
  ADD COLUMN address jsonb,
  ADD COLUMN work_mode text NOT NULL DEFAULT 'platform',
  ADD COLUMN correction_notes text,
  ADD COLUMN motofrete_compliance jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE courier_profiles
  ADD CONSTRAINT courier_profiles_cnh_not_blank_check CHECK (cnh_number IS NULL OR length(btrim(cnh_number)) > 0),
  ADD CONSTRAINT courier_profiles_work_mode_check CHECK (work_mode IN ('platform', 'store_exclusive', 'both')),
  ADD CONSTRAINT courier_profiles_online_requires_approved_check CHECK (
    (status = 'approved') OR (is_online = false AND is_available = false)
  );

ALTER TABLE courier_registration_requests
  ALTER COLUMN cnh_number DROP NOT NULL,
  ALTER COLUMN cnh_category DROP NOT NULL,
  ADD COLUMN whatsapp text,
  ADD COLUMN birth_date date,
  ADD COLUMN work_mode text NOT NULL DEFAULT 'platform';

ALTER TABLE courier_approval_history
  ADD COLUMN action text;
