-- Singleton platform-wide settings (founder controls).
CREATE TABLE IF NOT EXISTS public.platform_settings (
  id smallint PRIMARY KEY CHECK (id = 1),
  signup_enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id)
);

INSERT INTO public.platform_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY platform_settings_public_read
  ON public.platform_settings
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY platform_settings_update_admin
  ON public.platform_settings
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.platform_admins pa
      WHERE pa.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.platform_admins pa
      WHERE pa.user_id = auth.uid()
    )
  );

GRANT SELECT ON TABLE public.platform_settings TO anon;
GRANT SELECT ON TABLE public.platform_settings TO authenticated;
GRANT ALL ON TABLE public.platform_settings TO service_role;

COMMENT ON TABLE public.platform_settings IS 'Singleton platform-wide settings row (id = 1).';
COMMENT ON COLUMN public.platform_settings.signup_enabled IS 'When false, public self-service signup (/register) is disabled; invites still work.';
