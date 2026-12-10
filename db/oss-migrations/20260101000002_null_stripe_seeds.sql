-- Clear SaaS Stripe seed IDs so self-hosted instances do not inherit Ostrata Cloud catalog.

UPDATE public.platform_settings
SET
  stripe_product_id = NULL,
  stripe_price_monthly_id = NULL,
  stripe_price_yearly_id = NULL,
  stripe_prices_synced_at = NULL,
  updated_at = now()
WHERE id = 1;

UPDATE public.plugins
SET
  stripe_product_id = NULL,
  stripe_price_id = NULL,
  stripe_prices_synced_at = NULL
WHERE stripe_product_id IS NOT NULL
   OR stripe_price_id IS NOT NULL
   OR stripe_prices_synced_at IS NOT NULL;
