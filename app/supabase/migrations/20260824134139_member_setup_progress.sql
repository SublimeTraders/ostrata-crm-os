-- Per-member first-login setup guide progress (admin + personal tracks).

CREATE TABLE IF NOT EXISTS public.member_setup_progress (
  organization_id uuid NOT NULL REFERENCES public.organizations (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  intro_seen_at timestamptz,
  admin_intro_seen_at timestamptz,
  member_intro_seen_at timestamptz,
  marked_step_ids text[] NOT NULL DEFAULT '{}',
  active_track text CHECK (active_track IS NULL OR active_track IN ('admin', 'member')),
  active_step_id text,
  tour_active boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, user_id)
);

COMMENT ON TABLE public.member_setup_progress IS
  'Per-member first-login setup guide state (checklist marks, active tour step). Live facts overlay from integrations.';

ALTER TABLE public.member_setup_progress ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS member_setup_progress_select_own ON public.member_setup_progress;
CREATE POLICY member_setup_progress_select_own
  ON public.member_setup_progress
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS member_setup_progress_insert_own ON public.member_setup_progress;
CREATE POLICY member_setup_progress_insert_own
  ON public.member_setup_progress
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS member_setup_progress_update_own ON public.member_setup_progress;
CREATE POLICY member_setup_progress_update_own
  ON public.member_setup_progress
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS member_setup_progress_delete_own ON public.member_setup_progress;
CREATE POLICY member_setup_progress_delete_own
  ON public.member_setup_progress
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);
