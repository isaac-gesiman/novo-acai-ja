-- Migration 014: suporte a convites de vínculo entre lojas e entregadores próprios.
ALTER TYPE store_courier_status ADD VALUE IF NOT EXISTS 'invited';
