-- Lot3: Plugin list price (excl. VAT) + Stripe sync metadata
-- Mirrors platform seat pricing: admin sets monthly € HT → app creates Stripe Product/Price

ALTER TABLE public.plugins
  ADD COLUMN IF NOT EXISTS monthly_amount_cents integer,
  ADD COLUMN IF NOT EXISTS stripe_prices_synced_at timestamptz;

ALTER TABLE public.plugins
  DROP CONSTRAINT IF EXISTS plugins_monthly_amount_cents_check;

ALTER TABLE public.plugins
  ADD CONSTRAINT plugins_monthly_amount_cents_check
  CHECK (
    monthly_amount_cents IS NULL
    OR (monthly_amount_cents >= 100 AND monthly_amount_cents <= 10000000)
  );

COMMENT ON COLUMN public.plugins.monthly_amount_cents IS
  'List price excl. VAT in cents (EUR). Synced to Stripe Price via app; null = not priced yet.';
COMMENT ON COLUMN public.plugins.stripe_price_id IS
  'Active Stripe Price ID for monthly plugin subscription (created by sync).';
COMMENT ON COLUMN public.plugins.stripe_product_id IS
  'Stripe Product ID for this plugin (created by sync).';
COMMENT ON COLUMN public.plugins.stripe_prices_synced_at IS
  'Last successful Stripe Product/Price sync timestamp.';
