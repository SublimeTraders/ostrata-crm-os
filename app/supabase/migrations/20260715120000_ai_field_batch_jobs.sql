-- Admin batch jobs to generate AI fields after bulk import (or by object scope)

CREATE TABLE IF NOT EXISTS public.ai_field_batch_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES auth.users(id),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'running', 'succeeded', 'failed', 'cancelled')),
  mode text NOT NULL DEFAULT 'missing'
    CHECK (mode IN ('missing', 'all')),
  import_job_id uuid REFERENCES public.import_jobs(id) ON DELETE SET NULL,
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  record_queue jsonb NOT NULL DEFAULT '[]'::jsonb,
  cursor integer NOT NULL DEFAULT 0 CHECK (cursor >= 0),
  total_count integer NOT NULL DEFAULT 0 CHECK (total_count >= 0),
  processed_count integer NOT NULL DEFAULT 0 CHECK (processed_count >= 0),
  succeeded_count integer NOT NULL DEFAULT 0 CHECK (succeeded_count >= 0),
  failed_count integer NOT NULL DEFAULT 0 CHECK (failed_count >= 0),
  error_summary text,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX ai_field_batch_jobs_org_created_idx
  ON public.ai_field_batch_jobs (organization_id, created_at DESC);

CREATE INDEX ai_field_batch_jobs_org_status_idx
  ON public.ai_field_batch_jobs (organization_id, status);

COMMENT ON TABLE public.ai_field_batch_jobs IS 'Workspace admin batch generation of AI fields on CRM records.';

ALTER TABLE public.ai_field_batch_jobs ENABLE ROW LEVEL SECURITY;

CREATE POLICY ai_field_batch_jobs_admin_select ON public.ai_field_batch_jobs
  FOR SELECT TO authenticated
  USING (public.is_workspace_admin(organization_id));

CREATE POLICY ai_field_batch_jobs_admin_insert ON public.ai_field_batch_jobs
  FOR INSERT TO authenticated
  WITH CHECK (public.is_workspace_admin(organization_id));

CREATE POLICY ai_field_batch_jobs_admin_update ON public.ai_field_batch_jobs
  FOR UPDATE TO authenticated
  USING (public.is_workspace_admin(organization_id))
  WITH CHECK (public.is_workspace_admin(organization_id));

GRANT ALL ON TABLE public.ai_field_batch_jobs TO authenticated;
GRANT ALL ON TABLE public.ai_field_batch_jobs TO service_role;
