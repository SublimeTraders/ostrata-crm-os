-- Live view list: editable description + per-user pins.

ALTER TABLE public.live_views
  ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS public.live_view_pins (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  view_id uuid NOT NULL REFERENCES public.live_views(id) ON DELETE CASCADE,
  pinned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, view_id)
);

CREATE INDEX IF NOT EXISTS live_view_pins_user_pinned_idx
  ON public.live_view_pins (user_id, pinned_at DESC);

ALTER TABLE public.live_view_pins ENABLE ROW LEVEL SECURITY;

CREATE POLICY live_view_pins_select
  ON public.live_view_pins
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY live_view_pins_insert
  ON public.live_view_pins
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND public.can_access_live_view(view_id));

CREATE POLICY live_view_pins_delete
  ON public.live_view_pins
  FOR DELETE TO authenticated
  USING (user_id = auth.uid());

GRANT ALL ON TABLE public.live_view_pins TO anon;
GRANT ALL ON TABLE public.live_view_pins TO authenticated;
GRANT ALL ON TABLE public.live_view_pins TO service_role;
