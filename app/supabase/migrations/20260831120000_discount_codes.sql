-- Discount promo codes synced to Stripe Coupons + Promotion Codes.

CREATE TABLE IF NOT EXISTS public.discount_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL,
  percent_off integer NOT NULL,
  duration text NOT NULL,
  duration_in_months integer,
  eligibility text NOT NULL DEFAULT 'both',
  active boolean NOT NULL DEFAULT true,
  starts_at timestamptz,
  ends_at timestamptz,
  max_redemptions integer,
  internal_note text,
  stripe_coupon_id text NOT NULL,
  stripe_promotion_code_id text NOT NULL,
  created_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT discount_codes_code_format CHECK (code ~ '^[A-Z0-9_-]{3,32}$'),
  CONSTRAINT discount_codes_percent_off_check CHECK (percent_off >= 1 AND percent_off <= 100),
  CONSTRAINT discount_codes_duration_check CHECK (duration = ANY (ARRAY['once'::text, 'forever'::text, 'repeating'::text])),
  CONSTRAINT discount_codes_duration_months_check CHECK (
    (duration = 'repeating' AND duration_in_months IS NOT NULL AND duration_in_months >= 1 AND duration_in_months <= 36)
    OR (duration <> 'repeating' AND duration_in_months IS NULL)
  ),
  CONSTRAINT discount_codes_eligibility_check CHECK (eligibility = ANY (ARRAY['new'::text, 'existing'::text, 'both'::text])),
  CONSTRAINT discount_codes_max_redemptions_check CHECK (max_redemptions IS NULL OR max_redemptions >= 1),
  CONSTRAINT discount_codes_ends_after_starts CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at)
);

CREATE UNIQUE INDEX IF NOT EXISTS discount_codes_code_unique ON public.discount_codes (code);
CREATE UNIQUE INDEX IF NOT EXISTS discount_codes_stripe_promotion_code_id_unique
  ON public.discount_codes (stripe_promotion_code_id);
CREATE INDEX IF NOT EXISTS discount_codes_active_idx ON public.discount_codes (active);

COMMENT ON TABLE public.discount_codes IS 'Platform promo codes; Stripe Coupon + Promotion Code are source of truth for charging.';
COMMENT ON COLUMN public.discount_codes.eligibility IS 'new = first-time checkout only; existing = already subscribed orgs; both = either.';

CREATE TABLE IF NOT EXISTS public.discount_code_redemptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  discount_code_id uuid NOT NULL REFERENCES public.discount_codes (id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations (id) ON DELETE CASCADE,
  redeemed_at timestamptz NOT NULL DEFAULT now(),
  redeemed_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  source text NOT NULL,
  stripe_promotion_code_id text,
  stripe_subscription_id text,
  CONSTRAINT discount_code_redemptions_source_check CHECK (source = ANY (ARRAY['checkout'::text, 'dashboard_apply'::text]))
);

CREATE UNIQUE INDEX IF NOT EXISTS discount_code_redemptions_org_code_sub_unique
  ON public.discount_code_redemptions (
    organization_id,
    discount_code_id,
    COALESCE(stripe_subscription_id, '')
  );

CREATE INDEX IF NOT EXISTS discount_code_redemptions_code_idx
  ON public.discount_code_redemptions (discount_code_id);
CREATE INDEX IF NOT EXISTS discount_code_redemptions_org_idx
  ON public.discount_code_redemptions (organization_id);

COMMENT ON TABLE public.discount_code_redemptions IS 'Audit log of successful promo applies for admin usage counts and org history.';

ALTER TABLE public.discount_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.discount_code_redemptions ENABLE ROW LEVEL SECURITY;
-- No policies for anon/authenticated — service role only (platform admin + billing actions).
