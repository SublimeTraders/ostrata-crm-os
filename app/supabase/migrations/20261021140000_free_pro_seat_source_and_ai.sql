-- Free vs PRO: seat source, welcome AI credit, €5 monthly allowance default.

-- ---------------------------------------------------------------------------
-- Seat source: free | paid | platform (platform ≡ pro entitlements)
-- ---------------------------------------------------------------------------
ALTER TABLE public.organization_seats
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'paid';

ALTER TABLE public.organization_seats
  DROP CONSTRAINT IF EXISTS organization_seats_source_check;

ALTER TABLE public.organization_seats
  ADD CONSTRAINT organization_seats_source_check
  CHECK (source = ANY (ARRAY['free'::text, 'paid'::text, 'platform'::text]));

COMMENT ON COLUMN public.organization_seats.source IS
  'free = Free-plan CRM seats (max 3). paid = Stripe. platform = admin grant (pro entitlements).';

-- Existing orgs with a Stripe subscription → paid; others → platform (keep pro access).
UPDATE public.organization_seats s
SET source = CASE
  WHEN o.stripe_subscription_id IS NOT NULL
    OR o.billing_status IN ('active', 'trialing', 'past_due')
  THEN 'paid'
  ELSE 'platform'
END
FROM public.organizations o
WHERE o.id = s.organization_id;

CREATE INDEX IF NOT EXISTS organization_seats_org_source_idx
  ON public.organization_seats (organization_id, source);

-- Track whether this org uses the new Free pool (3 free seats on create).
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS free_seat_pool boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.organizations.free_seat_pool IS
  'True when org was created under Free CRM (3 free seats). Cancel restores free seats for these orgs.';

-- ---------------------------------------------------------------------------
-- Welcome grant ledger kind + idempotent RPC
-- ---------------------------------------------------------------------------
ALTER TABLE public.organization_ai_credit_ledger
  DROP CONSTRAINT IF EXISTS organization_ai_credit_ledger_kind_check;

ALTER TABLE public.organization_ai_credit_ledger
  ADD CONSTRAINT organization_ai_credit_ledger_kind_check
  CHECK (
    kind = ANY (
      ARRAY[
        'monthly_grant'::text,
        'allowance_expiry'::text,
        'consumption'::text,
        'topup'::text,
        'refund'::text,
        'admin_grant'::text,
        'welcome_grant'::text
      ]
    )
  );

CREATE UNIQUE INDEX IF NOT EXISTS organization_ai_credit_ledger_welcome_grant_uidx
  ON public.organization_ai_credit_ledger (organization_id)
  WHERE kind = 'welcome_grant';

-- €5 = 500 cents = 5_000_000 microcents
CREATE OR REPLACE FUNCTION public.grant_welcome_ai_credits(p_org_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_amount bigint := 5000000;
BEGIN
  PERFORM public.ensure_ai_credit_period(p_org_id);

  PERFORM 1 FROM public.organization_ai_wallets
  WHERE organization_id = p_org_id
  FOR UPDATE;

  BEGIN
    INSERT INTO public.organization_ai_credit_ledger
      (organization_id, kind, amount_microcents, purchased_delta_microcents, note)
    VALUES
      (p_org_id, 'welcome_grant', v_amount, v_amount, 'Free plan welcome AI credit');

    UPDATE public.organization_ai_wallets
    SET purchased_balance_microcents = purchased_balance_microcents + v_amount,
        updated_at = now()
    WHERE organization_id = p_org_id;

    RETURN true;
  EXCEPTION
    WHEN unique_violation THEN
      RETURN false;
  END;
END;
$$;

REVOKE ALL ON FUNCTION public.grant_welcome_ai_credits(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.grant_welcome_ai_credits(uuid) TO service_role;

-- ---------------------------------------------------------------------------
-- Monthly grant: €5 default; only active paid sub OR platform pro seats
-- ---------------------------------------------------------------------------
UPDATE public.platform_ai_billing_settings
SET monthly_allowance_cents = 500
WHERE id = 1 AND monthly_allowance_cents = 1000;

CREATE OR REPLACE FUNCTION public.ensure_ai_credit_period(p_org_id uuid)
RETURNS TABLE (
  allowance_microcents bigint,
  purchased_microcents bigint,
  credit_period text,
  preset_locked boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_period text := to_char(timezone('utc', now()), 'YYYY-MM');
  v_wallet public.organization_ai_wallets%ROWTYPE;
  v_billing_status text;
  v_has_platform_pro boolean := false;
  v_grant_microcents bigint := 0;
BEGIN
  INSERT INTO public.organization_ai_wallets (organization_id, credit_period)
  VALUES (p_org_id, v_period)
  ON CONFLICT (organization_id) DO NOTHING;

  SELECT * INTO v_wallet
  FROM public.organization_ai_wallets
  WHERE organization_id = p_org_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF v_wallet.credit_period IS DISTINCT FROM v_period THEN
    IF v_wallet.allowance_balance_microcents > 0 THEN
      INSERT INTO public.organization_ai_credit_ledger
        (organization_id, kind, amount_microcents, allowance_delta_microcents, period)
      VALUES
        (p_org_id, 'allowance_expiry', -v_wallet.allowance_balance_microcents,
         -v_wallet.allowance_balance_microcents, v_wallet.credit_period);
    END IF;

    UPDATE public.organization_ai_wallets
    SET allowance_balance_microcents = 0,
        credit_period = v_period,
        updated_at = now()
    WHERE organization_id = p_org_id;
  END IF;

  SELECT o.billing_status INTO v_billing_status
  FROM public.organizations o
  WHERE o.id = p_org_id;

  SELECT EXISTS (
    SELECT 1 FROM public.organization_seats s
    WHERE s.organization_id = p_org_id
      AND s.source = 'platform'
      AND (s.expires_at IS NULL OR s.expires_at > now())
  ) INTO v_has_platform_pro;

  IF v_billing_status = 'active' OR v_has_platform_pro THEN
    SELECT coalesce(s.monthly_allowance_cents, 0)::bigint * 10000
      INTO v_grant_microcents
    FROM public.platform_ai_billing_settings s
    WHERE s.id = 1;

    IF coalesce(v_grant_microcents, 0) > 0 THEN
      BEGIN
        INSERT INTO public.organization_ai_credit_ledger
          (organization_id, kind, amount_microcents, allowance_delta_microcents, period)
        VALUES
          (p_org_id, 'monthly_grant', v_grant_microcents, v_grant_microcents, v_period);

        UPDATE public.organization_ai_wallets
        SET allowance_balance_microcents = allowance_balance_microcents + v_grant_microcents,
            updated_at = now()
        WHERE organization_id = p_org_id;
      EXCEPTION
        WHEN unique_violation THEN
          NULL;
      END;
    END IF;
  END IF;

  RETURN QUERY
  SELECT w.allowance_balance_microcents,
         w.purchased_balance_microcents,
         w.credit_period,
         w.ai_quality_preset_locked
  FROM public.organization_ai_wallets w
  WHERE w.organization_id = p_org_id;
END;
$$;
