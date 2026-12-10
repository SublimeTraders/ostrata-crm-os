-- Workspace admin audit logs: user activity (CRUD, Pilot chat summaries) and MCP interactions.
-- Retained 14 days via purge RPCs + /api/cron/purge-workspace-logs.

CREATE TABLE IF NOT EXISTS public.workspace_activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  category text NOT NULL CHECK (category IN ('crud', 'chat', 'schema', 'integration')),
  action text NOT NULL CHECK (char_length(action) > 0 AND char_length(action) <= 128),
  source text NOT NULL CHECK (
    source IN (
      'operations',
      'api',
      'mcp',
      'pilot',
      'import',
      'web_form',
      'live_view',
      'inbound',
      'test'
    )
  ),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (pg_column_size(metadata) <= 2048),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX workspace_activity_logs_org_created_idx
  ON public.workspace_activity_logs (organization_id, created_at DESC, id DESC);

CREATE INDEX workspace_activity_logs_org_category_created_idx
  ON public.workspace_activity_logs (organization_id, category, created_at DESC);

COMMENT ON TABLE public.workspace_activity_logs IS
  'Org-scoped user activity audit (CRUD, Pilot turn summaries). Retained 14 days. Service-role insert only.';

CREATE TABLE IF NOT EXISTS public.workspace_mcp_interaction_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  connection_id uuid REFERENCES public.member_mcp_connections(id) ON DELETE SET NULL,
  connection_name text NOT NULL DEFAULT '',
  tool_name text NOT NULL CHECK (char_length(tool_name) > 0 AND char_length(tool_name) <= 128),
  status text NOT NULL CHECK (status IN ('success', 'error')),
  duration_ms integer CHECK (duration_ms IS NULL OR duration_ms >= 0),
  error text CHECK (error IS NULL OR char_length(error) <= 500),
  input_summary jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (pg_column_size(input_summary) <= 2048),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX workspace_mcp_interaction_logs_org_created_idx
  ON public.workspace_mcp_interaction_logs (organization_id, created_at DESC, id DESC);

CREATE INDEX workspace_mcp_interaction_logs_org_tool_created_idx
  ON public.workspace_mcp_interaction_logs (organization_id, tool_name, created_at DESC);

COMMENT ON TABLE public.workspace_mcp_interaction_logs IS
  'Org-scoped MCP tool invocation audit. Retained 14 days. Service-role insert only.';

CREATE OR REPLACE FUNCTION public.purge_workspace_activity_logs_older_than(
  cutoff interval DEFAULT interval '14 days'
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  deleted_count integer;
BEGIN
  DELETE FROM public.workspace_activity_logs
  WHERE created_at < now() - cutoff;
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.purge_workspace_mcp_interaction_logs_older_than(
  cutoff interval DEFAULT interval '14 days'
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  deleted_count integer;
BEGIN
  DELETE FROM public.workspace_mcp_interaction_logs
  WHERE created_at < now() - cutoff;
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$;

ALTER TABLE public.workspace_activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_mcp_interaction_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY workspace_activity_logs_admin_select
  ON public.workspace_activity_logs
  FOR SELECT
  TO authenticated
  USING (public.is_workspace_admin(organization_id));

CREATE POLICY workspace_mcp_interaction_logs_admin_select
  ON public.workspace_mcp_interaction_logs
  FOR SELECT
  TO authenticated
  USING (public.is_workspace_admin(organization_id));

GRANT SELECT ON TABLE public.workspace_activity_logs TO authenticated;
GRANT SELECT ON TABLE public.workspace_mcp_interaction_logs TO authenticated;
GRANT ALL ON TABLE public.workspace_activity_logs TO service_role;
GRANT ALL ON TABLE public.workspace_mcp_interaction_logs TO service_role;

GRANT EXECUTE ON FUNCTION public.purge_workspace_activity_logs_older_than(interval) TO service_role;
GRANT EXECUTE ON FUNCTION public.purge_workspace_mcp_interaction_logs_older_than(interval) TO service_role;
