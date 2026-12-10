-- Per-email-type kill switches for platform-triggered lifecycle emails
-- (e.g. paid_welcome, sent once on first Stripe conversion). Admin-editable
-- from /admin/communications.
CREATE TABLE IF NOT EXISTS public.platform_email_settings (
  email_key text PRIMARY KEY,
  enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users (id) ON DELETE SET NULL
);

COMMENT ON TABLE public.platform_email_settings IS
  'Enable/disable switches for platform-triggered lifecycle emails. Missing row = enabled (fail-open on defaults, fail-closed on read error — see lib/notifications/platform-email-settings.ts).';

INSERT INTO public.platform_email_settings (email_key, enabled)
VALUES ('paid_welcome', true)
ON CONFLICT (email_key) DO NOTHING;

ALTER TABLE public.platform_email_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS platform_email_settings_select_authenticated
  ON public.platform_email_settings;
CREATE POLICY platform_email_settings_select_authenticated
  ON public.platform_email_settings
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS platform_email_settings_write_admin
  ON public.platform_email_settings;
CREATE POLICY platform_email_settings_write_admin
  ON public.platform_email_settings
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.platform_admins pa WHERE pa.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.platform_admins pa WHERE pa.user_id = auth.uid()
    )
  );

GRANT SELECT ON TABLE public.platform_email_settings TO authenticated;
GRANT ALL ON TABLE public.platform_email_settings TO service_role;

-- Grant new page permission to existing platform admins (founders / current team).
UPDATE public.platform_admins
SET permissions = COALESCE(permissions, '{}'::jsonb) || '{"communications": true}'::jsonb;
