-- Last successful seat price sync to Stripe (platform admin Pricing page).
ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS stripe_prices_synced_at timestamptz;

COMMENT ON COLUMN public.platform_settings.stripe_prices_synced_at IS
  'When seat Stripe Product/Prices were last saved and synced from platform admin.';

UPDATE public.platform_settings
SET stripe_prices_synced_at = updated_at
WHERE stripe_price_monthly_id IS NOT NULL
  AND stripe_prices_synced_at IS NULL;
