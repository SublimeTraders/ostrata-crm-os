-- Platform feedback / bug reports from workspace users (Operations sidebar).

CREATE TABLE IF NOT EXISTS public.platform_feedback_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  organization_name text NOT NULL,
  workspace_slug text NOT NULL,
  submitted_by_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  submitted_by_user_name text,
  submitted_by_first_name text,
  submitted_by_last_name text,
  submitted_by_email text,
  type text NOT NULL CHECK (type IN ('bug_report', 'feature_request', 'other')),
  priority text CHECK (
    priority IS NULL
    OR priority IN ('minor', 'medium', 'major', 'blocker')
  ),
  subject text NOT NULL CHECK (char_length(trim(subject)) >= 1 AND char_length(subject) <= 200),
  description text NOT NULL CHECK (char_length(trim(description)) >= 1 AND char_length(description) <= 10000),
  image_storage_path text,
  image_mime_type text,
  image_file_name text,
  status text NOT NULL DEFAULT 'new' CHECK (
    status IN ('new', 'taken_into_account', 'working', 'closed')
  ),
  closed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT platform_feedback_tickets_bug_priority_check CHECK (
    (type = 'bug_report' AND priority IS NOT NULL)
    OR (type <> 'bug_report' AND priority IS NULL)
  )
);

CREATE INDEX platform_feedback_tickets_created_idx
  ON public.platform_feedback_tickets (created_at DESC);

CREATE INDEX platform_feedback_tickets_org_idx
  ON public.platform_feedback_tickets (organization_id);

CREATE INDEX platform_feedback_tickets_type_idx
  ON public.platform_feedback_tickets (type);

CREATE INDEX platform_feedback_tickets_priority_idx
  ON public.platform_feedback_tickets (priority)
  WHERE priority IS NOT NULL;

CREATE INDEX platform_feedback_tickets_status_idx
  ON public.platform_feedback_tickets (status)
  WHERE status <> 'closed';

COMMENT ON TABLE public.platform_feedback_tickets IS
  'User-submitted platform feedback, bug reports, and feature requests from Operations.';

ALTER TABLE public.platform_feedback_tickets ENABLE ROW LEVEL SECURITY;

CREATE POLICY platform_feedback_tickets_member_insert
  ON public.platform_feedback_tickets
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_workspace_member(organization_id)
    AND submitted_by_user_id = auth.uid()
  );

CREATE POLICY platform_feedback_tickets_admin_select
  ON public.platform_feedback_tickets
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.platform_admins pa
      WHERE pa.user_id = auth.uid()
    )
  );

CREATE POLICY platform_feedback_tickets_admin_update
  ON public.platform_feedback_tickets
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.platform_admins pa
      WHERE pa.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.platform_admins pa
      WHERE pa.user_id = auth.uid()
    )
  );

GRANT ALL ON TABLE public.platform_feedback_tickets TO authenticated;
GRANT ALL ON TABLE public.platform_feedback_tickets TO service_role;
