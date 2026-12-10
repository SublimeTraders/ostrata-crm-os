-- Welcome “play with” AI credit: €5 → €3 (3_000_000 microcents).
CREATE OR REPLACE FUNCTION public.grant_welcome_ai_credits(p_org_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_amount bigint := 3000000;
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
