-- Harden dangerous grants / policies for self-hosted installs.

-- Organization bootstrap must not be callable by anon (or casual authenticated clients).
REVOKE ALL ON FUNCTION public.create_organization_with_owner(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_organization_with_owner(text) TO service_role;

-- Drop overly broad GRANT ALL from anon on a few high-impact tables when present.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'permission_profiles',
    'organization_seats',
    'organizations',
    'organization_members',
    'platform_settings',
    'platform_admins'
  ]
  LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon', t);
      -- Keep authenticated/service_role as upstream RLS expects; re-grant SELECT
      -- where public read is intentional (platform_settings signup flag).
    END IF;
  END LOOP;
END $$;

GRANT SELECT ON TABLE public.platform_settings TO anon, authenticated;

-- Platform AI prompt sections: platform admins only (was SELECT to all authenticated).
DROP POLICY IF EXISTS platform_ai_prompt_sections_select_authenticated
  ON public.platform_ai_prompt_sections;
DROP POLICY IF EXISTS platform_ai_prompt_sections_select_admin
  ON public.platform_ai_prompt_sections;
CREATE POLICY platform_ai_prompt_sections_select_admin
  ON public.platform_ai_prompt_sections
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.platform_admins pa WHERE pa.user_id = auth.uid()
    )
  );

REVOKE ALL ON TABLE public.platform_ai_prompt_sections FROM anon;
REVOKE ALL ON TABLE public.platform_ai_prompt_sections FROM authenticated;
GRANT SELECT ON TABLE public.platform_ai_prompt_sections TO authenticated;
GRANT ALL ON TABLE public.platform_ai_prompt_sections TO service_role;

-- Platform email settings: platform admins only.
DROP POLICY IF EXISTS platform_email_settings_select_authenticated
  ON public.platform_email_settings;
DROP POLICY IF EXISTS platform_email_settings_select_admin
  ON public.platform_email_settings;
CREATE POLICY platform_email_settings_select_admin
  ON public.platform_email_settings
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.platform_admins pa WHERE pa.user_id = auth.uid()
    )
  );

REVOKE ALL ON TABLE public.platform_email_settings FROM anon;
REVOKE ALL ON TABLE public.platform_email_settings FROM authenticated;
GRANT SELECT ON TABLE public.platform_email_settings TO authenticated;
GRANT ALL ON TABLE public.platform_email_settings TO service_role;
