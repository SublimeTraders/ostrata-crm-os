-- Workspace data export: schedules, jobs (immutable audit log), and storage bucket.

CREATE TABLE IF NOT EXISTS public.workspace_export_schedules (
  organization_id uuid PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  frequency text NOT NULL DEFAULT 'weekly'
    CHECK (frequency IN ('weekly', 'monthly')),
  day_of_week smallint
    CHECK (day_of_week IS NULL OR (day_of_week >= 0 AND day_of_week <= 6)),
  day_of_month smallint
    CHECK (day_of_month IS NULL OR (day_of_month >= 1 AND day_of_month <= 28)),
  preferred_hour smallint NOT NULL DEFAULT 2
    CHECK (preferred_hour >= 0 AND preferred_hour <= 23),
  timezone text NOT NULL DEFAULT 'UTC',
  start_date date NOT NULL,
  end_date date NOT NULL,
  encoding text NOT NULL DEFAULT 'utf-8',
  replace_carriage_returns boolean NOT NULL DEFAULT true,
  include_all_objects boolean NOT NULL DEFAULT true,
  schema_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  next_run_at timestamptz,
  last_run_at timestamptz,
  updated_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT workspace_export_schedules_date_range CHECK (end_date >= start_date)
);

COMMENT ON TABLE public.workspace_export_schedules IS
  'Per-workspace recurring data export schedule (0 or 1 row per org).';

CREATE TABLE IF NOT EXISTS public.workspace_export_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES auth.users(id),
  trigger text NOT NULL
    CHECK (trigger IN ('manual', 'scheduled')),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'running', 'succeeded', 'failed')),
  encoding text NOT NULL DEFAULT 'utf-8',
  replace_carriage_returns boolean NOT NULL DEFAULT true,
  include_all_objects boolean NOT NULL DEFAULT true,
  schema_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  object_summaries jsonb NOT NULL DEFAULT '[]'::jsonb,
  total_record_count integer NOT NULL DEFAULT 0 CHECK (total_record_count >= 0),
  storage_path text,
  file_size_bytes bigint CHECK (file_size_bytes IS NULL OR file_size_bytes >= 0),
  expires_at timestamptz,
  error_summary text,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS workspace_export_jobs_org_created_idx
  ON public.workspace_export_jobs (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS workspace_export_jobs_org_status_idx
  ON public.workspace_export_jobs (organization_id, status);
CREATE INDEX IF NOT EXISTS workspace_export_jobs_expires_idx
  ON public.workspace_export_jobs (expires_at)
  WHERE storage_path IS NOT NULL;

CREATE INDEX IF NOT EXISTS workspace_export_schedules_due_idx
  ON public.workspace_export_schedules (next_run_at)
  WHERE enabled = true;

COMMENT ON TABLE public.workspace_export_jobs IS
  'Immutable audit log of workspace data exports. ZIP files expire after 48h; rows are never deleted.';

ALTER TABLE public.workspace_export_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_export_jobs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS workspace_export_schedules_admin_select ON public.workspace_export_schedules;
CREATE POLICY workspace_export_schedules_admin_select ON public.workspace_export_schedules
  FOR SELECT TO authenticated
  USING (public.is_workspace_admin(organization_id));

DROP POLICY IF EXISTS workspace_export_schedules_admin_insert ON public.workspace_export_schedules;
CREATE POLICY workspace_export_schedules_admin_insert ON public.workspace_export_schedules
  FOR INSERT TO authenticated
  WITH CHECK (public.is_workspace_admin(organization_id));

DROP POLICY IF EXISTS workspace_export_schedules_admin_update ON public.workspace_export_schedules;
CREATE POLICY workspace_export_schedules_admin_update ON public.workspace_export_schedules
  FOR UPDATE TO authenticated
  USING (public.is_workspace_admin(organization_id))
  WITH CHECK (public.is_workspace_admin(organization_id));

DROP POLICY IF EXISTS workspace_export_jobs_admin_select ON public.workspace_export_jobs;
CREATE POLICY workspace_export_jobs_admin_select ON public.workspace_export_jobs
  FOR SELECT TO authenticated
  USING (public.is_workspace_admin(organization_id));

DROP POLICY IF EXISTS workspace_export_jobs_admin_insert ON public.workspace_export_jobs;
CREATE POLICY workspace_export_jobs_admin_insert ON public.workspace_export_jobs
  FOR INSERT TO authenticated
  WITH CHECK (public.is_workspace_admin(organization_id));

DROP POLICY IF EXISTS workspace_export_jobs_admin_update ON public.workspace_export_jobs;
CREATE POLICY workspace_export_jobs_admin_update ON public.workspace_export_jobs
  FOR UPDATE TO authenticated
  USING (public.is_workspace_admin(organization_id))
  WITH CHECK (public.is_workspace_admin(organization_id));

-- No DELETE policy on workspace_export_jobs — logs are permanent.

GRANT ALL ON TABLE public.workspace_export_schedules TO authenticated;
GRANT ALL ON TABLE public.workspace_export_schedules TO service_role;
GRANT ALL ON TABLE public.workspace_export_jobs TO authenticated;
GRANT ALL ON TABLE public.workspace_export_jobs TO service_role;

-- Private storage bucket for export ZIP files (48h retention via cron purge).

INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('workspace-exports', 'workspace-exports', false, 524288000)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit;

DROP POLICY IF EXISTS workspace_exports_storage_select ON storage.objects;
CREATE POLICY workspace_exports_storage_select
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'workspace-exports'
    AND public.is_workspace_admin((split_part(name, '/', 1))::uuid)
  );
