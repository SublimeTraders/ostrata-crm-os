-- Batch-resolve auth user emails for platform admin UI (avoids N getUserById calls).
CREATE OR REPLACE FUNCTION public.admin_auth_user_emails(p_user_ids uuid[])
RETURNS TABLE (user_id uuid, email text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT u.id, u.email::text
  FROM auth.users u
  WHERE cardinality(p_user_ids) > 0
    AND u.id = ANY(p_user_ids);
$$;

REVOKE ALL ON FUNCTION public.admin_auth_user_emails(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_auth_user_emails(uuid[]) TO service_role;
