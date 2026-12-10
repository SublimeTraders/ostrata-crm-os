-- Bulk data import jobs and in-app workspace notifications

CREATE TABLE IF NOT EXISTS public.import_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES auth.users(id),
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'validated', 'pending', 'running', 'succeeded', 'failed', 'cancelled')),
  file_name text NOT NULL,
  row_count integer NOT NULL DEFAULT 0 CHECK (row_count >= 0),
  source_type text NOT NULL DEFAULT 'spreadsheet'
    CHECK (source_type IN ('spreadsheet', 'external_crm', 'custom')),
  duplicate_mode text NOT NULL DEFAULT 'create'
    CHECK (duplicate_mode IN ('create', 'skip', 'update')),
  primary_schema_id uuid NOT NULL REFERENCES public.custom_object_schemas(id) ON DELETE RESTRICT,
  parsed_data jsonb NOT NULL DEFAULT '{"headers":[],"rows":[]}'::jsonb,
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  schema_snapshot jsonb,
  validation_result jsonb,
  result_summary jsonb,
  error_summary text,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT import_jobs_file_name_check CHECK (
    char_length(trim(file_name)) >= 1 AND char_length(file_name) <= 255
  )
);

CREATE INDEX import_jobs_org_created_idx
  ON public.import_jobs (organization_id, created_at DESC);
CREATE INDEX import_jobs_org_status_idx
  ON public.import_jobs (organization_id, status);

COMMENT ON TABLE public.import_jobs IS 'Workspace admin bulk import jobs (CSV/XLSX).';

CREATE TABLE IF NOT EXISTS public.workspace_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type text NOT NULL DEFAULT 'import_job',
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT workspace_notifications_title_check CHECK (
    char_length(trim(title)) >= 1 AND char_length(title) <= 200
  )
);

CREATE INDEX workspace_notifications_user_unread_idx
  ON public.workspace_notifications (user_id, created_at DESC)
  WHERE read_at IS NULL;
CREATE INDEX workspace_notifications_org_idx
  ON public.workspace_notifications (organization_id, created_at DESC);

COMMENT ON TABLE public.workspace_notifications IS 'In-app notifications for workspace members (import completion, etc.).';

ALTER TABLE public.import_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY import_jobs_admin_select ON public.import_jobs
  FOR SELECT TO authenticated
  USING (public.is_workspace_admin(organization_id));

CREATE POLICY import_jobs_admin_insert ON public.import_jobs
  FOR INSERT TO authenticated
  WITH CHECK (public.is_workspace_admin(organization_id));

CREATE POLICY import_jobs_admin_update ON public.import_jobs
  FOR UPDATE TO authenticated
  USING (public.is_workspace_admin(organization_id))
  WITH CHECK (public.is_workspace_admin(organization_id));

CREATE POLICY import_jobs_admin_delete ON public.import_jobs
  FOR DELETE TO authenticated
  USING (public.is_workspace_admin(organization_id));

CREATE POLICY workspace_notifications_recipient_select ON public.workspace_notifications
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY workspace_notifications_recipient_update ON public.workspace_notifications
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY workspace_notifications_admin_insert ON public.workspace_notifications
  FOR INSERT TO authenticated
  WITH CHECK (public.is_workspace_admin(organization_id));

GRANT ALL ON TABLE public.import_jobs TO authenticated;
GRANT ALL ON TABLE public.import_jobs TO service_role;
GRANT ALL ON TABLE public.workspace_notifications TO authenticated;
GRANT ALL ON TABLE public.workspace_notifications TO service_role;
