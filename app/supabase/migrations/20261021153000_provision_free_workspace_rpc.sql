-- Atomic Free workspace provisioning (bypasses PostgREST schema-cache / RLS edge cases).
CREATE OR REPLACE FUNCTION public.provision_free_workspace(
  p_org_id uuid,
  p_owner_user_id uuid,
  p_free_seat_count integer DEFAULT 3
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing integer;
  v_to_create integer;
  v_seat_id uuid;
  v_assigned boolean := false;
BEGIN
  IF p_org_id IS NULL OR p_owner_user_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_args');
  END IF;

  IF p_free_seat_count IS NULL OR p_free_seat_count < 1 OR p_free_seat_count > 50 THEN
    p_free_seat_count := 3;
  END IF;

  UPDATE public.organizations
  SET free_seat_pool = true
  WHERE id = p_org_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'org_not_found');
  END IF;

  SELECT count(*)::integer INTO v_existing
  FROM public.organization_seats
  WHERE organization_id = p_org_id
    AND source = 'free';

  v_to_create := greatest(0, p_free_seat_count - coalesce(v_existing, 0));

  IF v_to_create > 0 THEN
    INSERT INTO public.organization_seats (
      organization_id, assigned_user_id, expires_at, created_by, source
    )
    SELECT p_org_id, NULL, NULL, p_owner_user_id, 'free'
    FROM generate_series(1, v_to_create);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.organization_seats s
    WHERE s.organization_id = p_org_id
      AND s.assigned_user_id = p_owner_user_id
      AND (s.expires_at IS NULL OR s.expires_at > now())
  ) THEN
    SELECT s.id INTO v_seat_id
    FROM public.organization_seats s
    WHERE s.organization_id = p_org_id
      AND s.assigned_user_id IS NULL
      AND (s.expires_at IS NULL OR s.expires_at > now())
    ORDER BY CASE WHEN s.source = 'free' THEN 0 ELSE 1 END, s.created_at
    LIMIT 1
    FOR UPDATE SKIP LOCKED;

    IF v_seat_id IS NOT NULL THEN
      UPDATE public.organization_seats
      SET assigned_user_id = p_owner_user_id,
          updated_at = now()
      WHERE id = v_seat_id;
      v_assigned := true;
    END IF;
  ELSE
    v_assigned := true;
  END IF;

  BEGIN
    PERFORM public.grant_welcome_ai_credits(p_org_id);
  EXCEPTION
    WHEN OTHERS THEN
      NULL;
  END;

  RETURN jsonb_build_object(
    'ok', true,
    'free_seats_created', v_to_create,
    'owner_assigned', v_assigned
  );
END;
$$;

REVOKE ALL ON FUNCTION public.provision_free_workspace(uuid, uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.provision_free_workspace(uuid, uuid, integer) TO service_role;

COMMENT ON FUNCTION public.provision_free_workspace(uuid, uuid, integer) IS
  'Idempotent Free plan bootstrap: free_seat_pool flag, free seats, owner assignment, welcome AI credit.';
