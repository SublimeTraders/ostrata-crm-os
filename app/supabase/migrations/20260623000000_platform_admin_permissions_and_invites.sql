-- Page-scoped platform admin permissions and invite-only onboarding.

ALTER TABLE public.platform_admins
  ADD COLUMN IF NOT EXISTS permissions jsonb NOT NULL DEFAULT '{"organizations":true,"accounts":true,"feedback":true,"seo":true,"admins":true}'::jsonb,
  ADD COLUMN IF NOT EXISTS invited_by uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

UPDATE public.platform_admins
SET permissions = '{"organizations":true,"accounts":true,"feedback":true,"seo":true,"admins":true}'::jsonb
WHERE permissions IS NULL
   OR permissions = '{}'::jsonb;

CREATE TABLE IF NOT EXISTS public.platform_admin_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  recipient_name text NOT NULL,
  permissions jsonb NOT NULL,
  locale text NOT NULL DEFAULT 'en',
  token text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  expires_at timestamptz NOT NULL,
  invited_by uuid NOT NULL REFERENCES auth.users(id),
  auth_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  accepted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT platform_admin_invites_email_normalized CHECK (email = lower(trim(both from email))),
  CONSTRAINT platform_admin_invites_locale_check CHECK (locale = ANY (ARRAY['en'::text, 'fr'::text])),
  CONSTRAINT platform_admin_invites_status_check CHECK (
    status = ANY (ARRAY['pending'::text, 'accepted'::text, 'revoked'::text, 'expired'::text])
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS platform_admin_invites_token_unique
  ON public.platform_admin_invites USING btree (token);

CREATE UNIQUE INDEX IF NOT EXISTS platform_admin_invites_pending_email_unique
  ON public.platform_admin_invites USING btree (email)
  WHERE status = 'pending'::text;

CREATE INDEX IF NOT EXISTS platform_admin_invites_status_idx
  ON public.platform_admin_invites USING btree (status);

ALTER TABLE public.platform_admin_invites ENABLE ROW LEVEL SECURITY;

CREATE POLICY platform_admin_invites_service_role_all
  ON public.platform_admin_invites
  TO service_role
  USING (true)
  WITH CHECK (true);

GRANT ALL ON TABLE public.platform_admin_invites TO service_role;

COMMENT ON TABLE public.platform_admin_invites IS 'Invite-only onboarding for platform admins with page-scoped permissions.';
COMMENT ON COLUMN public.platform_admins.permissions IS 'Page-level access flags for /admin routes.';
