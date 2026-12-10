-- Share live views with permission profiles (all members on that profile gain access).

CREATE TABLE IF NOT EXISTS public.live_view_profile_shares (
  view_id uuid NOT NULL REFERENCES public.live_views(id) ON DELETE CASCADE,
  permission_profile_id uuid NOT NULL REFERENCES public.permission_profiles(id) ON DELETE CASCADE,
  shared_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (view_id, permission_profile_id)
);

CREATE INDEX IF NOT EXISTS live_view_profile_shares_profile_idx
  ON public.live_view_profile_shares (permission_profile_id, shared_at DESC);

ALTER TABLE public.live_view_profile_shares ENABLE ROW LEVEL SECURITY;

CREATE POLICY live_view_profile_shares_delete
  ON public.live_view_profile_shares
  FOR DELETE TO authenticated
  USING (public.is_live_view_owner(view_id));

CREATE POLICY live_view_profile_shares_insert
  ON public.live_view_profile_shares
  FOR INSERT TO authenticated
  WITH CHECK (public.is_live_view_owner(view_id));

CREATE POLICY live_view_profile_shares_select
  ON public.live_view_profile_shares
  FOR SELECT TO authenticated
  USING (public.can_access_live_view(view_id));

GRANT ALL ON TABLE public.live_view_profile_shares TO anon;
GRANT ALL ON TABLE public.live_view_profile_shares TO authenticated;
GRANT ALL ON TABLE public.live_view_profile_shares TO service_role;

CREATE OR REPLACE FUNCTION public.can_access_live_view(p_view_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.live_views v
    WHERE v.id = p_view_id
      AND public.is_workspace_member(v.organization_id)
      AND (
        v.owner_user_id = auth.uid()
        OR EXISTS (
          SELECT 1
          FROM public.live_view_shares s
          WHERE s.view_id = v.id
            AND s.user_id = auth.uid()
        )
        OR EXISTS (
          SELECT 1
          FROM public.live_view_profile_shares ps
          JOIN public.organization_members om
            ON om.permission_profile_id = ps.permission_profile_id
           AND om.user_id = auth.uid()
           AND om.organization_id = v.organization_id
          WHERE ps.view_id = v.id
        )
      )
  );
$$;
