-- Migration 011: fluxo completo de cadastro, análise, aprovação e gestão de lojas.
-- - Adiciona estado 'under_review' ao enum store_status.
-- - Adiciona whatsapp, responsible_name e correction_notes em stores.
-- - Permite location nulo em store_addresses (cadastro manual sem GPS obrigatório).
-- - Adiciona coluna action em store_approval_history para rastrear ações administrativas.

ALTER TYPE store_status ADD VALUE IF NOT EXISTS 'under_review';

ALTER TABLE stores
  ADD COLUMN whatsapp text,
  ADD COLUMN responsible_name text,
  ADD COLUMN correction_notes text;

ALTER TABLE store_addresses
  ALTER COLUMN location DROP NOT NULL;

ALTER TABLE store_approval_history
  ADD COLUMN action text;
