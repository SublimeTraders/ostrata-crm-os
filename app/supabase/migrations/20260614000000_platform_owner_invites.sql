-- Platform-admin invites for new workspace owners (bypasses closed public signup).
CREATE TABLE IF NOT EXISTS public.platform_owner_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  recipient_name text NOT NULL,
  company_name text NOT NULL,
  token text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  expires_at timestamptz NOT NULL,
  invited_by uuid NOT NULL REFERENCES auth.users(id),
  organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL,
  auth_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  accepted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT platform_owner_invites_email_normalized CHECK (email = lower(trim(both from email))),
  CONSTRAINT platform_owner_invites_status_check CHECK (
    status = ANY (ARRAY['pending'::text, 'accepted'::text, 'revoked'::text, 'expired'::text])
  )
);

CREATE UNIQUE INDEX platform_owner_invites_token_unique
  ON public.platform_owner_invites USING btree (token);

CREATE UNIQUE INDEX platform_owner_invites_pending_email_unique
  ON public.platform_owner_invites USING btree (email)
  WHERE status = 'pending'::text;

CREATE INDEX platform_owner_invites_status_idx
  ON public.platform_owner_invites USING btree (status);

ALTER TABLE public.platform_owner_invites ENABLE ROW LEVEL SECURITY;

CREATE POLICY platform_owner_invites_service_role_all
  ON public.platform_owner_invites
  TO service_role
  USING (true)
  WITH CHECK (true);

GRANT ALL ON TABLE public.platform_owner_invites TO service_role;

COMMENT ON TABLE public.platform_owner_invites IS 'Platform-admin invites for provisioning a new workspace owner when public signup is closed.';
