-- Member-owned MCP connection keys (omk_) — separate from workspace_api_keys (osk_).

CREATE TABLE IF NOT EXISTS public.member_mcp_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  key_prefix text NOT NULL,
  key_hash text NOT NULL,
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT member_mcp_connections_key_prefix_check CHECK (char_length(key_prefix) >= 8),
  CONSTRAINT member_mcp_connections_name_check CHECK (
    char_length(trim(both from name)) >= 1 AND char_length(name) <= 120
  )
);

CREATE UNIQUE INDEX member_mcp_connections_key_hash_unique
  ON public.member_mcp_connections (key_hash);

CREATE INDEX member_mcp_connections_org_user_idx
  ON public.member_mcp_connections (organization_id, user_id);

CREATE INDEX member_mcp_connections_prefix_active_idx
  ON public.member_mcp_connections (key_prefix)
  WHERE revoked_at IS NULL;

COMMENT ON TABLE public.member_mcp_connections IS
  'Per-member MCP connection keys for /api/mcp. Secrets stored as SHA-256 hash only.';

ALTER TABLE public.member_mcp_connections ENABLE ROW LEVEL SECURITY;

CREATE POLICY member_mcp_connections_member_select
  ON public.member_mcp_connections
  FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    AND organization_id IN (
      SELECT organization_id FROM public.organization_members WHERE user_id = auth.uid()
    )
  );

CREATE POLICY member_mcp_connections_member_insert
  ON public.member_mcp_connections
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND organization_id IN (
      SELECT organization_id FROM public.organization_members WHERE user_id = auth.uid()
    )
  );

CREATE POLICY member_mcp_connections_member_update
  ON public.member_mcp_connections
  FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

GRANT ALL ON TABLE public.member_mcp_connections TO authenticated;
GRANT ALL ON TABLE public.member_mcp_connections TO service_role;
