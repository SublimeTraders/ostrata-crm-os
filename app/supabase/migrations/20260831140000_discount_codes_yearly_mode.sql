-- Yearly prepaid behavior when a promo code is applied (Option B).

ALTER TABLE public.discount_codes
  ADD COLUMN IF NOT EXISTS yearly_mode text NOT NULL DEFAULT 'stack_platform',
  ADD COLUMN IF NOT EXISTS yearly_discount_percent integer;

ALTER TABLE public.discount_codes
  DROP CONSTRAINT IF EXISTS discount_codes_yearly_mode_check;
ALTER TABLE public.discount_codes
  ADD CONSTRAINT discount_codes_yearly_mode_check
  CHECK (yearly_mode = ANY (ARRAY['stack_platform'::text, 'stack_custom'::text, 'promo_only'::text]));

ALTER TABLE public.discount_codes
  DROP CONSTRAINT IF EXISTS discount_codes_yearly_discount_percent_check;
ALTER TABLE public.discount_codes
  ADD CONSTRAINT discount_codes_yearly_discount_percent_check
  CHECK (
    (yearly_mode = 'stack_custom' AND yearly_discount_percent IS NOT NULL AND yearly_discount_percent >= 0 AND yearly_discount_percent <= 90)
    OR (yearly_mode <> 'stack_custom' AND yearly_discount_percent IS NULL)
  );

COMMENT ON COLUMN public.discount_codes.yearly_mode IS 'stack_platform = platform yearly % then promo; stack_custom = code yearly % then promo; promo_only = coupon on monthly×12 (no prepaid).';
COMMENT ON COLUMN public.discount_codes.yearly_discount_percent IS 'Custom yearly prepaid % when yearly_mode = stack_custom; ignored otherwise.';
