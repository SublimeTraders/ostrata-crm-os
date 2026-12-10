-- Unique connector name per member among active (non-revoked) connections.

CREATE UNIQUE INDEX IF NOT EXISTS member_mcp_connections_active_name_unique
  ON public.member_mcp_connections (
    organization_id,
    user_id,
    lower(trim(both from name))
  )
  WHERE revoked_at IS NULL;
