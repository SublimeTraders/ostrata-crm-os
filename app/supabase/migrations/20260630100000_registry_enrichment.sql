-- French company registry enrichment: workspace settings, provenance, audit, BODACC events.

CREATE TABLE IF NOT EXISTS public.workspace_registry_settings (
  organization_id uuid PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  updated_by uuid REFERENCES auth.users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.workspace_registry_settings IS
  'Workspace toggle for French registry enrichment (recherche-entreprises, BODACC, VIES). Disabled by default.';

CREATE TABLE IF NOT EXISTS public.registry_field_provenance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  record_id uuid NOT NULL REFERENCES public.custom_records(id) ON DELETE CASCADE,
  field_api_name text NOT NULL,
  source text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT registry_field_provenance_source_check CHECK (source IN ('manual', 'registry')),
  CONSTRAINT registry_field_provenance_record_field_key UNIQUE (organization_id, record_id, field_api_name)
);

CREATE INDEX IF NOT EXISTS registry_field_provenance_record_idx
  ON public.registry_field_provenance (organization_id, record_id);

CREATE TABLE IF NOT EXISTS public.registry_enrichment_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  record_id uuid REFERENCES public.custom_records(id) ON DELETE SET NULL,
  source_api text NOT NULL,
  query text,
  siren text,
  fields_changed jsonb,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS registry_enrichment_logs_org_created_idx
  ON public.registry_enrichment_logs (organization_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.registry_bodacc_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  company_record_id uuid NOT NULL REFERENCES public.custom_records(id) ON DELETE CASCADE,
  bodacc_record_id text NOT NULL,
  event_type text,
  published_at timestamptz,
  summary text,
  proposed_changes jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT registry_bodacc_events_status_check CHECK (status IN ('pending', 'applied', 'dismissed')),
  CONSTRAINT registry_bodacc_events_org_bodacc_key UNIQUE (organization_id, bodacc_record_id)
);

CREATE INDEX IF NOT EXISTS registry_bodacc_events_company_pending_idx
  ON public.registry_bodacc_events (organization_id, company_record_id, status)
  WHERE status = 'pending';

-- SIREN unique per workspace within each Companies schema (schema_id differs per org).
CREATE UNIQUE INDEX IF NOT EXISTS custom_records_org_schema_siren_unique
  ON public.custom_records (org_id, schema_id, (custom_data->>'siren'))
  WHERE custom_data->>'siren' IS NOT NULL
    AND btrim(custom_data->>'siren') <> '';

ALTER TABLE public.workspace_registry_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.registry_field_provenance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.registry_enrichment_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.registry_bodacc_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY workspace_registry_settings_select ON public.workspace_registry_settings
  FOR SELECT TO authenticated
  USING (organization_id = public.current_user_org_id());

CREATE POLICY workspace_registry_settings_admin_write ON public.workspace_registry_settings
  FOR ALL TO authenticated
  USING (
    organization_id = public.current_user_org_id()
    AND public.is_workspace_admin(organization_id)
  )
  WITH CHECK (
    organization_id = public.current_user_org_id()
    AND public.is_workspace_admin(organization_id)
  );

CREATE POLICY registry_field_provenance_select ON public.registry_field_provenance
  FOR SELECT TO authenticated
  USING (organization_id = public.current_user_org_id());

CREATE POLICY registry_field_provenance_write ON public.registry_field_provenance
  FOR ALL TO authenticated
  USING (organization_id = public.current_user_org_id())
  WITH CHECK (organization_id = public.current_user_org_id());

CREATE POLICY registry_enrichment_logs_select_admin ON public.registry_enrichment_logs
  FOR SELECT TO authenticated
  USING (
    organization_id = public.current_user_org_id()
    AND public.is_workspace_admin(organization_id)
  );

CREATE POLICY registry_bodacc_events_select ON public.registry_bodacc_events
  FOR SELECT TO authenticated
  USING (organization_id = public.current_user_org_id());

CREATE POLICY registry_bodacc_events_write ON public.registry_bodacc_events
  FOR ALL TO authenticated
  USING (organization_id = public.current_user_org_id())
  WITH CHECK (organization_id = public.current_user_org_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.workspace_registry_settings TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.registry_field_provenance TO authenticated;
GRANT SELECT ON public.registry_enrichment_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.registry_bodacc_events TO authenticated;

GRANT ALL ON public.workspace_registry_settings TO service_role;
GRANT ALL ON public.registry_field_provenance TO service_role;
GRANT ALL ON public.registry_enrichment_logs TO service_role;
GRANT ALL ON public.registry_bodacc_events TO service_role;
