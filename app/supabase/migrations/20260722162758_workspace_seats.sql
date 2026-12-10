-- Workspace seats + guest role/profile + Stripe billing stubs.

-- ---------------------------------------------------------------------------
-- Role: guest
-- ---------------------------------------------------------------------------
ALTER TABLE public.organization_members
  DROP CONSTRAINT IF EXISTS organization_members_role_check;

ALTER TABLE public.organization_members
  ADD CONSTRAINT organization_members_role_check
  CHECK (role = ANY (ARRAY['owner'::text, 'admin'::text, 'member'::text, 'guest'::text]));

-- ---------------------------------------------------------------------------
-- System guest permission profile
-- ---------------------------------------------------------------------------
INSERT INTO public.permission_profiles (
  id,
  organization_id,
  api_name,
  name,
  description,
  is_system,
  permissions
)
VALUES (
  '00000000-0000-4000-a000-000000000003',
  NULL,
  'guest',
  'Guest',
  'Unlicensed member: read-only standard objects (app enforces 25-record cap). No setup, create, update, or delete.',
  true,
  '{
    "setup": {"access": false},
    "object": {"create": false, "update": false, "delete": false},
    "field": {"create": false, "update": false, "delete": false},
    "record": {"view": true, "create": false, "update": false, "delete": false}
  }'::jsonb
)
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- organization_seats
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.organization_seats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  assigned_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  expires_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX organization_seats_org_idx
  ON public.organization_seats (organization_id);

CREATE INDEX organization_seats_org_expires_idx
  ON public.organization_seats (organization_id, expires_at);

CREATE INDEX organization_seats_assigned_user_idx
  ON public.organization_seats (organization_id, assigned_user_id)
  WHERE assigned_user_id IS NOT NULL;

-- At most one assigned seat per user per org (expired seats must clear assignment).
CREATE UNIQUE INDEX organization_seats_one_assignment_per_user
  ON public.organization_seats (organization_id, assigned_user_id)
  WHERE assigned_user_id IS NOT NULL;

COMMENT ON TABLE public.organization_seats IS
  'Individual seat entitlements per workspace. NULL expires_at = never. Active = expires_at IS NULL OR expires_at > now().';

COMMENT ON COLUMN public.organization_seats.expires_at IS
  'NULL means never expires. When past now(), seat is inactive and assignment must be cleared.';

COMMENT ON COLUMN public.organization_seats.created_by IS
  'Platform admin (or system) who added the seat.';

ALTER TABLE public.organization_seats ENABLE ROW LEVEL SECURITY;

-- Workspace admins can read seats for their org; mutations go through service role / platform admin.
CREATE POLICY organization_seats_admin_select
  ON public.organization_seats
  FOR SELECT
  TO authenticated
  USING (public.is_workspace_admin(organization_id));

CREATE POLICY organization_seats_member_own_select
  ON public.organization_seats
  FOR SELECT
  TO authenticated
  USING (
    assigned_user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.organization_members om
      WHERE om.organization_id = organization_seats.organization_id
        AND om.user_id = auth.uid()
    )
  );

GRANT ALL ON TABLE public.organization_seats TO anon;
GRANT ALL ON TABLE public.organization_seats TO authenticated;
GRANT ALL ON TABLE public.organization_seats TO service_role;

-- ---------------------------------------------------------------------------
-- Invite / join-request: assign_seat
-- ---------------------------------------------------------------------------
ALTER TABLE public.workspace_member_invites
  ADD COLUMN IF NOT EXISTS assign_seat boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.workspace_member_invites.assign_seat IS
  'When true, accepting the invite consumes an available seat if one exists; otherwise member joins as guest.';

ALTER TABLE public.workspace_join_requests
  ADD COLUMN IF NOT EXISTS assign_seat boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.workspace_join_requests.assign_seat IS
  'When true on approval, assign an available seat; otherwise member joins as guest.';

-- ---------------------------------------------------------------------------
-- Stripe billing stubs on organizations
-- ---------------------------------------------------------------------------
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS stripe_subscription_id text;

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS billing_status text;

COMMENT ON COLUMN public.organizations.stripe_subscription_id IS
  'Stripe subscription id stub for future seat purchases.';

COMMENT ON COLUMN public.organizations.billing_status IS
  'Billing status stub (e.g. active, past_due) for future Stripe sync.';

-- ---------------------------------------------------------------------------
-- Backfill: one never-expiring seat per existing member, assigned
-- ---------------------------------------------------------------------------
INSERT INTO public.organization_seats (
  organization_id,
  assigned_user_id,
  expires_at,
  created_by,
  created_at,
  updated_at
)
SELECT
  om.organization_id,
  om.user_id,
  NULL,
  om.user_id,
  now(),
  now()
FROM public.organization_members om
WHERE NOT EXISTS (
  SELECT 1
  FROM public.organization_seats s
  WHERE s.organization_id = om.organization_id
    AND s.assigned_user_id = om.user_id
);
