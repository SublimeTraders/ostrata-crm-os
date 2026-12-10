-- Self-host: monthly AI allowance without Stripe billing_status / paid seats.
-- Based on public.ensure_ai_credit_period from 20261021140000, with the
-- billing_status / platform-pro gate removed.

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

  -- OSS: always attempt monthly grant (no billing_status / Stripe gate).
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

  RETURN QUERY
  SELECT w.allowance_balance_microcents,
         w.purchased_balance_microcents,
         w.credit_period,
         w.ai_quality_preset_locked
  FROM public.organization_ai_wallets w
  WHERE w.organization_id = p_org_id;
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_ai_credit_period(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ensure_ai_credit_period(uuid) TO service_role;
