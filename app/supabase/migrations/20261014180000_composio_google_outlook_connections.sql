-- Composio-managed Gmail / Calendar / Outlook / Drive connections (alongside legacy Google OAuth).

CREATE TABLE IF NOT EXISTS public.organization_google_provider_settings (
  organization_id uuid PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  provider text NOT NULL DEFAULT 'legacy',
  updated_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT organization_google_provider_settings_provider_check
    CHECK (provider IN ('legacy', 'composio'))
);

COMMENT ON TABLE public.organization_google_provider_settings IS
  'Temporary testing switch: legacy Google OAuth vs Composio for Google-shaped context.';

CREATE TABLE IF NOT EXISTS public.user_composio_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  toolkit text NOT NULL,
  composio_connected_account_id text NOT NULL,
  composio_user_id text NOT NULL,
  account_email text,
  account_label text,
  is_primary boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'active',
  last_error text,
  connected_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_composio_connections_toolkit_check
    CHECK (toolkit IN ('gmail', 'googlecalendar', 'outlook')),
  CONSTRAINT user_composio_connections_status_check
    CHECK (status IN ('active', 'error', 'revoked')),
  CONSTRAINT user_composio_connections_account_id_key UNIQUE (composio_connected_account_id)
);

CREATE INDEX IF NOT EXISTS user_composio_connections_user_toolkit_idx
  ON public.user_composio_connections (organization_id, user_id, toolkit)
  WHERE status = 'active';

CREATE UNIQUE INDEX IF NOT EXISTS user_composio_connections_primary_uidx
  ON public.user_composio_connections (organization_id, user_id, toolkit)
  WHERE is_primary = true AND status = 'active';

COMMENT ON TABLE public.user_composio_connections IS
  'Per-user Composio connected accounts for Gmail, Google Calendar, and Outlook. Multiple accounts per toolkit allowed.';

CREATE TABLE IF NOT EXISTS public.workspace_composio_drive_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  composio_connected_account_id text NOT NULL,
  composio_user_id text NOT NULL,
  connected_by uuid REFERENCES auth.users(id),
  account_email text,
  account_label text,
  is_primary boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'active',
  last_error text,
  connected_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT workspace_composio_drive_connections_status_check
    CHECK (status IN ('active', 'error', 'revoked')),
  CONSTRAINT workspace_composio_drive_connections_account_id_key UNIQUE (composio_connected_account_id)
);

CREATE INDEX IF NOT EXISTS workspace_composio_drive_connections_org_idx
  ON public.workspace_composio_drive_connections (organization_id)
  WHERE status = 'active';

CREATE UNIQUE INDEX IF NOT EXISTS workspace_composio_drive_connections_primary_uidx
  ON public.workspace_composio_drive_connections (organization_id)
  WHERE is_primary = true AND status = 'active';

COMMENT ON TABLE public.workspace_composio_drive_connections IS
  'Workspace-admin Composio Google Drive connections. Multiple Drives per org allowed.';

ALTER TABLE public.organization_google_provider_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_composio_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_composio_drive_connections ENABLE ROW LEVEL SECURITY;

CREATE POLICY organization_google_provider_settings_select
  ON public.organization_google_provider_settings
  FOR SELECT TO authenticated
  USING (organization_id = public.current_user_org_id());

CREATE POLICY organization_google_provider_settings_admin_all
  ON public.organization_google_provider_settings
  FOR ALL TO authenticated
  USING (
    organization_id = public.current_user_org_id()
    AND public.is_workspace_admin(organization_id)
  )
  WITH CHECK (
    organization_id = public.current_user_org_id()
    AND public.is_workspace_admin(organization_id)
  );

CREATE POLICY user_composio_connections_select_own
  ON public.user_composio_connections
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    AND organization_id = public.current_user_org_id()
  );

CREATE POLICY user_composio_connections_select_admin
  ON public.user_composio_connections
  FOR SELECT TO authenticated
  USING (
    organization_id = public.current_user_org_id()
    AND public.is_workspace_admin(organization_id)
  );

CREATE POLICY workspace_composio_drive_connections_select
  ON public.workspace_composio_drive_connections
  FOR SELECT TO authenticated
  USING (organization_id = public.current_user_org_id());

CREATE POLICY workspace_composio_drive_connections_admin_all
  ON public.workspace_composio_drive_connections
  FOR ALL TO authenticated
  USING (
    organization_id = public.current_user_org_id()
    AND public.is_workspace_admin(organization_id)
  )
  WITH CHECK (
    organization_id = public.current_user_org_id()
    AND public.is_workspace_admin(organization_id)
  );

GRANT ALL ON TABLE public.organization_google_provider_settings TO anon;
GRANT ALL ON TABLE public.organization_google_provider_settings TO authenticated;
GRANT ALL ON TABLE public.organization_google_provider_settings TO service_role;

GRANT ALL ON TABLE public.user_composio_connections TO anon;
GRANT ALL ON TABLE public.user_composio_connections TO authenticated;
GRANT ALL ON TABLE public.user_composio_connections TO service_role;

GRANT ALL ON TABLE public.workspace_composio_drive_connections TO anon;
GRANT ALL ON TABLE public.workspace_composio_drive_connections TO authenticated;
GRANT ALL ON TABLE public.workspace_composio_drive_connections TO service_role;
