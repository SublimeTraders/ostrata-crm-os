-- Self-serve Stripe billing: platform price catalog + org subscription fields.

ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS seat_monthly_amount_cents integer NOT NULL DEFAULT 2900,
  ADD COLUMN IF NOT EXISTS currency text NOT NULL DEFAULT 'eur',
  ADD COLUMN IF NOT EXISTS yearly_discount_percent integer NOT NULL DEFAULT 20,
  ADD COLUMN IF NOT EXISTS stripe_product_id text,
  ADD COLUMN IF NOT EXISTS stripe_price_monthly_id text,
  ADD COLUMN IF NOT EXISTS stripe_price_yearly_id text;

ALTER TABLE public.platform_settings
  DROP CONSTRAINT IF EXISTS platform_settings_seat_monthly_amount_cents_check;
ALTER TABLE public.platform_settings
  ADD CONSTRAINT platform_settings_seat_monthly_amount_cents_check
  CHECK (seat_monthly_amount_cents >= 100 AND seat_monthly_amount_cents <= 10000000);

ALTER TABLE public.platform_settings
  DROP CONSTRAINT IF EXISTS platform_settings_yearly_discount_percent_check;
ALTER TABLE public.platform_settings
  ADD CONSTRAINT platform_settings_yearly_discount_percent_check
  CHECK (yearly_discount_percent >= 0 AND yearly_discount_percent <= 90);

ALTER TABLE public.platform_settings
  DROP CONSTRAINT IF EXISTS platform_settings_currency_check;
ALTER TABLE public.platform_settings
  ADD CONSTRAINT platform_settings_currency_check
  CHECK (currency = 'eur');

COMMENT ON COLUMN public.platform_settings.seat_monthly_amount_cents IS
  'List price per seat per month in smallest currency unit (excl. VAT).';
COMMENT ON COLUMN public.platform_settings.yearly_discount_percent IS
  'Discount applied to monthly×12 for yearly prepaid price.';
COMMENT ON COLUMN public.platform_settings.stripe_product_id IS
  'Stripe Product id for OSTRATA Seat.';
COMMENT ON COLUMN public.platform_settings.stripe_price_monthly_id IS
  'Active Stripe Price id (monthly recurring).';
COMMENT ON COLUMN public.platform_settings.stripe_price_yearly_id IS
  'Active Stripe Price id (yearly recurring).';

-- Seed Stripe IDs from test bootstrap (env may override via ensure; app syncs on admin save).
UPDATE public.platform_settings
SET
  seat_monthly_amount_cents = 2900,
  currency = 'eur',
  yearly_discount_percent = 20,
  stripe_product_id = COALESCE(stripe_product_id, ''),
  stripe_price_monthly_id = COALESCE(stripe_price_monthly_id, ''),
  stripe_price_yearly_id = COALESCE(stripe_price_yearly_id, ''),
  updated_at = now()
WHERE id = 1;

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS billing_interval text,
  ADD COLUMN IF NOT EXISTS billing_seat_quantity integer,
  ADD COLUMN IF NOT EXISTS billing_period_end timestamptz,
  ADD COLUMN IF NOT EXISTS billing_trial_end timestamptz;

ALTER TABLE public.organizations
  DROP CONSTRAINT IF EXISTS organizations_billing_interval_check;
ALTER TABLE public.organizations
  ADD CONSTRAINT organizations_billing_interval_check
  CHECK (billing_interval IS NULL OR billing_interval = ANY (ARRAY['month'::text, 'year'::text]));

ALTER TABLE public.organizations
  DROP CONSTRAINT IF EXISTS organizations_billing_seat_quantity_check;
ALTER TABLE public.organizations
  ADD CONSTRAINT organizations_billing_seat_quantity_check
  CHECK (billing_seat_quantity IS NULL OR (billing_seat_quantity >= 1 AND billing_seat_quantity <= 500));

COMMENT ON COLUMN public.organizations.billing_interval IS 'Stripe subscription interval: month | year.';
COMMENT ON COLUMN public.organizations.billing_seat_quantity IS 'Paid seat quantity from Stripe subscription.';
COMMENT ON COLUMN public.organizations.billing_period_end IS 'Current Stripe subscription period end.';
COMMENT ON COLUMN public.organizations.billing_trial_end IS 'Stripe trial end when status is trialing.';
COMMENT ON COLUMN public.organizations.billing_status IS
  'Stripe-aligned status: trialing | active | past_due | unpaid | canceled | incomplete | null.';
