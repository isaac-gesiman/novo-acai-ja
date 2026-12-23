-- Migration 001: extensões, tipos enumerados e função de atualização de timestamp.
-- Valores monetários são armazenados em centavos (BIGINT), nunca em ponto flutuante.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS postgis;

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TYPE user_status AS ENUM ('active', 'inactive', 'suspended');
CREATE TYPE document_type AS ENUM ('cpf', 'cnpj');
CREATE TYPE store_status AS ENUM ('pending', 'approved', 'suspended', 'rejected');
CREATE TYPE registration_request_status AS ENUM ('pending', 'approved', 'rejected', 'withdrawn');
CREATE TYPE store_member_status AS ENUM ('invited', 'active', 'suspended', 'removed');
CREATE TYPE courier_status AS ENUM ('pending', 'approved', 'rejected', 'suspended');
CREATE TYPE courier_document_type AS ENUM ('cnh', 'profile_photo', 'other');
CREATE TYPE courier_vehicle_type AS ENUM ('bicycle', 'motorcycle', 'car', 'other');
CREATE TYPE payout_method AS ENUM ('pix', 'bank_transfer', 'provider_wallet');
CREATE TYPE payout_status AS ENUM ('pending', 'active', 'suspended');
CREATE TYPE product_kind AS ENUM ('acai_tradicional', 'vitamina', 'other');
CREATE TYPE straw_policy AS ENUM ('never', 'required');
CREATE TYPE mix_style AS ENUM ('layered', 'homogeneous', 'not_applicable');
CREATE TYPE selection_type AS ENUM ('single', 'multiple');
CREATE TYPE cart_status AS ENUM ('active', 'converted', 'abandoned', 'expired');
CREATE TYPE fulfillment_type AS ENUM ('delivery', 'pickup');
CREATE TYPE order_status AS ENUM (
  'awaiting_payment',
  'received',
  'accepted',
  'preparing',
  'ready',
  'out_for_delivery',
  'delivered',
  'cancelled'
);
CREATE TYPE payment_method AS ENUM ('pix', 'credit_card', 'debit_card', 'boleto', 'wallet', 'cash');
CREATE TYPE payment_status AS ENUM (
  'pending',
  'authorized',
  'paid',
  'failed',
  'cancelled',
  'refunded',
  'partially_refunded',
  'chargeback'
);
CREATE TYPE payment_event_status AS ENUM ('received', 'processing', 'processed', 'failed', 'ignored');
CREATE TYPE refund_status AS ENUM ('pending', 'approved', 'processed', 'failed', 'cancelled');
CREATE TYPE recipient_owner_type AS ENUM ('store', 'courier', 'platform');
CREATE TYPE recipient_status AS ENUM ('pending', 'active', 'suspended');
CREATE TYPE subscription_interval AS ENUM ('monthly', 'yearly');
CREATE TYPE subscription_status AS ENUM ('trialing', 'active', 'past_due', 'cancelled', 'expired', 'suspended');
CREATE TYPE subscription_payment_status AS ENUM ('pending', 'paid', 'failed', 'refunded', 'cancelled');
CREATE TYPE delivery_status AS ENUM (
  'pending_assignment',
  'offered',
  'assigned',
  'accepted',
  'picked_up',
  'in_transit',
  'delivered',
  'failed',
  'cancelled'
);
CREATE TYPE delivery_assignment_status AS ENUM ('assigned', 'accepted', 'rejected', 'cancelled', 'completed');
CREATE TYPE delivery_offer_status AS ENUM ('pending', 'accepted', 'declined', 'expired', 'cancelled');
CREATE TYPE notification_channel AS ENUM ('in_app', 'email', 'sms', 'push', 'websocket');
CREATE TYPE notification_status AS ENUM ('pending', 'sent', 'delivered', 'read', 'failed', 'cancelled');
CREATE TYPE review_status AS ENUM ('published', 'hidden', 'pending_moderation');
CREATE TYPE discount_type AS ENUM ('fixed', 'percentage');
CREATE TYPE consent_type AS ENUM (
  'terms_of_use',
  'privacy_policy',
  'marketing',
  'location_tracking',
  'data_processing'
);
CREATE TYPE data_request_type AS ENUM ('access', 'correction', 'deletion', 'portability', 'anonymization');
CREATE TYPE data_request_status AS ENUM ('pending', 'in_progress', 'completed', 'rejected');
CREATE TYPE campaign_type AS ENUM ('promotion', 'coupon', 'banner', 'email', 'push', 'other');
CREATE TYPE admin_record_type AS ENUM (
  'approval',
  'rejection',
  'suspension',
  'reactivation',
  'dispute_resolution',
  'subscription_override',
  'other'
);
