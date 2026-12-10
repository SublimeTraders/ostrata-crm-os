-- Lot3: Add stripe_price_id to plugins table for admin price configuration

ALTER TABLE public.plugins
  ADD COLUMN IF NOT EXISTS stripe_price_id TEXT;

COMMENT ON COLUMN public.plugins.stripe_price_id IS 'Stripe Price ID for plugin subscriptions (configured by platform admin)';
