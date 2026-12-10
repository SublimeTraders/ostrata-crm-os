-- Member personal AI preferences (role, tone, address, proactive opt-in).
-- Workspace instructions live on organizations; platform base stays in code.

CREATE TABLE IF NOT EXISTS public.member_ai_preferences (
  organization_id uuid NOT NULL REFERENCES public.organizations (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  job_role text,
  address_as text,
  tone text,
  preferred_reply_language text DEFAULT 'auto',
  extra_context text,
  proactive_enabled boolean NOT NULL DEFAULT false,
  proactive_quiet_hours jsonb,
  proactive_max_per_day integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, user_id),
  CONSTRAINT member_ai_preferences_extra_context_len CHECK (
    extra_context IS NULL OR char_length(extra_context) <= 1000
  )
);

COMMENT ON TABLE public.member_ai_preferences IS
  'Per-member Pilot personalization (User Context). Does not override platform safety or workspace compliance.';

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS workspace_ai_instructions text;

COMMENT ON COLUMN public.organizations.workspace_ai_instructions IS
  'Optional workspace instructions appended to Pilot system prompt. NULL = platform default only.';

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS proactive_ai_enabled boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.organizations.proactive_ai_enabled IS
  'Workspace master switch for Pilot proactive nudges (rules land in a later phase).';

ALTER TABLE public.member_ai_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS member_ai_preferences_select_own ON public.member_ai_preferences;
CREATE POLICY member_ai_preferences_select_own
  ON public.member_ai_preferences
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS member_ai_preferences_insert_own ON public.member_ai_preferences;
CREATE POLICY member_ai_preferences_insert_own
  ON public.member_ai_preferences
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS member_ai_preferences_update_own ON public.member_ai_preferences;
CREATE POLICY member_ai_preferences_update_own
  ON public.member_ai_preferences
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS member_ai_preferences_delete_own ON public.member_ai_preferences;
CREATE POLICY member_ai_preferences_delete_own
  ON public.member_ai_preferences
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);
