-- Pilot overdue follow-up drafts: approval-gated batch email queue.

CREATE TABLE public.pilot_followup_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  thread_id uuid REFERENCES public.pilot_threads(id) ON DELETE SET NULL,
  batch_id uuid NOT NULL,
  task_record_id uuid,
  contact_record_id uuid,
  task_title text,
  contact_name text,
  to_email text NOT NULL,
  cc jsonb NOT NULL DEFAULT '[]'::jsonb,
  from_connection_id text,
  subject text NOT NULL DEFAULT '',
  body text NOT NULL DEFAULT '',
  gmail_thread_id text,
  in_reply_to_message_id text,
  last_exchange_excerpt text,
  days_overdue int,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'approved', 'skipped', 'sending', 'sent', 'failed')),
  approved_by uuid REFERENCES auth.users(id),
  approved_at timestamptz,
  sent_message_id text,
  error text,
  crm_update jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX pilot_followup_drafts_org_id_idx
  ON public.pilot_followup_drafts (org_id);

CREATE INDEX pilot_followup_drafts_batch_id_idx
  ON public.pilot_followup_drafts (batch_id);

CREATE INDEX pilot_followup_drafts_user_id_idx
  ON public.pilot_followup_drafts (user_id);

CREATE INDEX pilot_followup_drafts_status_idx
  ON public.pilot_followup_drafts (status);

CREATE TRIGGER trg_pilot_followup_drafts_updated_at
  BEFORE UPDATE ON public.pilot_followup_drafts
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.pilot_followup_drafts ENABLE ROW LEVEL SECURITY;

-- Owner pattern: org member AND row owner (same spirit as pilot_threads insert owner check).
CREATE POLICY pilot_followup_drafts_select
  ON public.pilot_followup_drafts
  FOR SELECT TO authenticated
  USING (
    org_id = public.current_user_org_id()
    AND user_id = auth.uid()
  );

CREATE POLICY pilot_followup_drafts_insert
  ON public.pilot_followup_drafts
  FOR INSERT TO authenticated
  WITH CHECK (
    org_id = public.current_user_org_id()
    AND user_id = auth.uid()
  );

CREATE POLICY pilot_followup_drafts_update
  ON public.pilot_followup_drafts
  FOR UPDATE TO authenticated
  USING (
    org_id = public.current_user_org_id()
    AND user_id = auth.uid()
  )
  WITH CHECK (
    org_id = public.current_user_org_id()
    AND user_id = auth.uid()
  );

CREATE POLICY pilot_followup_drafts_delete
  ON public.pilot_followup_drafts
  FOR DELETE TO authenticated
  USING (
    org_id = public.current_user_org_id()
    AND user_id = auth.uid()
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.pilot_followup_drafts TO authenticated;
GRANT ALL ON TABLE public.pilot_followup_drafts TO service_role;

COMMENT ON TABLE public.pilot_followup_drafts IS
  'Approval-gated Pilot follow-up email drafts queued by prepare_followup_batch.';
