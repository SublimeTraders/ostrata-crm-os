-- Telegram integration: workspace settings and per-user account links.

CREATE TABLE IF NOT EXISTS public.organization_telegram_settings (
  organization_id uuid PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  enabled_by uuid REFERENCES auth.users(id),
  enabled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.organization_telegram_settings IS
  'Workspace admin toggle for Telegram Pilot. Webhook checks enabled before processing messages.';

CREATE TABLE IF NOT EXISTS public.user_telegram_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  telegram_user_id text NOT NULL,
  telegram_chat_id text NOT NULL,
  telegram_username text,
  status text NOT NULL DEFAULT 'active',
  active_pilot_thread_id uuid REFERENCES public.pilot_threads(id) ON DELETE SET NULL,
  linked_at timestamptz NOT NULL DEFAULT now(),
  last_message_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_telegram_links_status_check CHECK (status IN ('active', 'revoked')),
  CONSTRAINT user_telegram_links_user_org_key UNIQUE (user_id, organization_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS user_telegram_links_telegram_user_active_idx
  ON public.user_telegram_links (telegram_user_id)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS user_telegram_links_org_idx
  ON public.user_telegram_links (organization_id, status);

COMMENT ON TABLE public.user_telegram_links IS
  'Links workspace members to the shared OSTRATA Telegram bot. Writes from webhook use service role.';

ALTER TABLE public.organization_telegram_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_telegram_links ENABLE ROW LEVEL SECURITY;

CREATE POLICY organization_telegram_settings_select ON public.organization_telegram_settings
  FOR SELECT TO authenticated
  USING (organization_id = public.current_user_org_id());

CREATE POLICY organization_telegram_settings_admin_update ON public.organization_telegram_settings
  FOR ALL TO authenticated
  USING (
    organization_id = public.current_user_org_id()
    AND public.is_workspace_admin(organization_id)
  )
  WITH CHECK (
    organization_id = public.current_user_org_id()
    AND public.is_workspace_admin(organization_id)
  );

CREATE POLICY user_telegram_links_select_own ON public.user_telegram_links
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    AND organization_id = public.current_user_org_id()
  );

CREATE POLICY user_telegram_links_select_admin ON public.user_telegram_links
  FOR SELECT TO authenticated
  USING (
    organization_id = public.current_user_org_id()
    AND public.is_workspace_admin(organization_id)
  );

CREATE POLICY user_telegram_links_delete_own ON public.user_telegram_links
  FOR DELETE TO authenticated
  USING (
    user_id = auth.uid()
    AND organization_id = public.current_user_org_id()
  );

GRANT ALL ON TABLE public.organization_telegram_settings TO anon;
GRANT ALL ON TABLE public.organization_telegram_settings TO authenticated;
GRANT ALL ON TABLE public.organization_telegram_settings TO service_role;

GRANT ALL ON TABLE public.user_telegram_links TO anon;
GRANT ALL ON TABLE public.user_telegram_links TO authenticated;
GRANT ALL ON TABLE public.user_telegram_links TO service_role;
