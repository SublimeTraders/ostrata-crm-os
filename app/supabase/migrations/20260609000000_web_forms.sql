-- Embeddable web forms mapped to CRM objects

CREATE TABLE IF NOT EXISTS public.web_forms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  schema_id uuid NOT NULL REFERENCES public.custom_object_schemas(id) ON DELETE CASCADE,
  name text NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  definition jsonb NOT NULL DEFAULT '{"fields":[]}'::jsonb,
  created_by uuid REFERENCES auth.users(id),
  updated_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  CONSTRAINT web_forms_name_check CHECK (
    char_length(trim(name)) >= 1 AND char_length(name) <= 200
  )
);

CREATE INDEX web_forms_org_updated_idx ON public.web_forms (organization_id, updated_at DESC);
CREATE INDEX web_forms_org_schema_idx ON public.web_forms (organization_id, schema_id);
CREATE INDEX web_forms_published_idx ON public.web_forms (id) WHERE status = 'published';

COMMENT ON TABLE public.web_forms IS 'Embeddable web forms mapped to a single CRM object schema.';

CREATE TABLE IF NOT EXISTS public.web_form_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  form_id uuid NOT NULL REFERENCES public.web_forms(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  record_id uuid NOT NULL REFERENCES public.custom_records(id) ON DELETE CASCADE,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  field_values jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX web_form_submissions_form_submitted_idx
  ON public.web_form_submissions (form_id, submitted_at DESC);
CREATE INDEX web_form_submissions_org_idx
  ON public.web_form_submissions (organization_id);

COMMENT ON TABLE public.web_form_submissions IS 'Audit log of public web form submissions linked to created records.';

ALTER TABLE public.web_forms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.web_form_submissions ENABLE ROW LEVEL SECURITY;

CREATE POLICY web_forms_member_select ON public.web_forms
  FOR SELECT TO authenticated
  USING (public.is_workspace_member(organization_id));

CREATE POLICY web_forms_admin_insert ON public.web_forms
  FOR INSERT TO authenticated
  WITH CHECK (public.is_workspace_admin(organization_id));

CREATE POLICY web_forms_admin_update ON public.web_forms
  FOR UPDATE TO authenticated
  USING (public.is_workspace_admin(organization_id))
  WITH CHECK (public.is_workspace_admin(organization_id));

CREATE POLICY web_forms_admin_delete ON public.web_forms
  FOR DELETE TO authenticated
  USING (public.is_workspace_admin(organization_id));

CREATE POLICY web_form_submissions_member_select ON public.web_form_submissions
  FOR SELECT TO authenticated
  USING (public.is_workspace_member(organization_id));

CREATE POLICY web_form_submissions_admin_delete ON public.web_form_submissions
  FOR DELETE TO authenticated
  USING (public.is_workspace_admin(organization_id));

GRANT ALL ON TABLE public.web_forms TO anon;
GRANT ALL ON TABLE public.web_forms TO authenticated;
GRANT ALL ON TABLE public.web_forms TO service_role;

GRANT ALL ON TABLE public.web_form_submissions TO anon;
GRANT ALL ON TABLE public.web_form_submissions TO authenticated;
GRANT ALL ON TABLE public.web_form_submissions TO service_role;
