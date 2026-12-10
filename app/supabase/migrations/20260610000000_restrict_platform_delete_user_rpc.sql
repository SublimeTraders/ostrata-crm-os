-- Restrict platform_delete_user_auth_blockers to the service role only.
-- The function is SECURITY DEFINER and mutates invite/audit data for an
-- arbitrary user id; its only legitimate caller is the platform-admin
-- delete-user flow, which uses the service role client
-- (lib/admin/delete-user.ts). The initial schema granted EXECUTE to anon
-- and authenticated, letting any client invoke it via PostgREST.

REVOKE ALL ON FUNCTION public.platform_delete_user_auth_blockers(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_delete_user_auth_blockers(uuid) FROM anon;
REVOKE ALL ON FUNCTION public.platform_delete_user_auth_blockers(uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.platform_delete_user_auth_blockers(uuid) TO service_role;
