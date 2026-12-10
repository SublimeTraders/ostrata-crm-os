-- Per-user pins for Operations pilot threads (personal + shared).

CREATE TABLE IF NOT EXISTS public.pilot_thread_pins (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  thread_id uuid NOT NULL REFERENCES public.pilot_threads(id) ON DELETE CASCADE,
  pinned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, thread_id)
);

CREATE INDEX IF NOT EXISTS pilot_thread_pins_user_pinned_idx
  ON public.pilot_thread_pins (user_id, pinned_at DESC);

ALTER TABLE public.pilot_thread_pins ENABLE ROW LEVEL SECURITY;

CREATE POLICY pilot_thread_pins_select
  ON public.pilot_thread_pins
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY pilot_thread_pins_insert
  ON public.pilot_thread_pins
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND public.can_access_pilot_thread(thread_id));

CREATE POLICY pilot_thread_pins_delete
  ON public.pilot_thread_pins
  FOR DELETE TO authenticated
  USING (user_id = auth.uid());

GRANT ALL ON TABLE public.pilot_thread_pins TO anon;
GRANT ALL ON TABLE public.pilot_thread_pins TO authenticated;
GRANT ALL ON TABLE public.pilot_thread_pins TO service_role;
