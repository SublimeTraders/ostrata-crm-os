-- Record notes: per-record timeline child of custom_records (mirrors record_attachments).

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE IF NOT EXISTS public.record_notes (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  organization_id uuid NOT NULL,
  schema_id uuid NOT NULL,
  record_id uuid NOT NULL,
  body text NOT NULL,
  created_by uuid,
  source text NOT NULL DEFAULT 'user',
  created_at timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT record_notes_pkey PRIMARY KEY (id),
  CONSTRAINT record_notes_body_len_check CHECK (char_length(btrim(body)) > 0 AND char_length(body) <= 32768),
  CONSTRAINT record_notes_source_check CHECK (source = ANY (ARRAY['user'::text, 'system'::text, 'mcp'::text, 'api'::text])),
  CONSTRAINT record_notes_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE,
  CONSTRAINT record_notes_schema_id_fkey FOREIGN KEY (schema_id) REFERENCES public.custom_object_schemas(id) ON DELETE CASCADE,
  CONSTRAINT record_notes_record_id_fkey FOREIGN KEY (record_id) REFERENCES public.custom_records(id) ON DELETE CASCADE,
  CONSTRAINT record_notes_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE INDEX record_notes_org_record_idx
  ON public.record_notes USING btree (organization_id, schema_id, record_id, created_at DESC);

CREATE INDEX record_notes_body_trgm_idx
  ON public.record_notes USING gin (body gin_trgm_ops);

ALTER TABLE public.record_notes OWNER TO postgres;
ALTER TABLE public.record_notes ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.can_access_record_note(p_note_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.record_notes n
    WHERE n.id = p_note_id
      AND public.is_workspace_member(n.organization_id)
  );
$$;

ALTER FUNCTION public.can_access_record_note(uuid) OWNER TO postgres;

CREATE OR REPLACE FUNCTION public.can_insert_record_note(
  p_org_id uuid,
  p_schema_id uuid,
  p_record_id uuid,
  p_created_by uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT public.is_workspace_member(p_org_id)
    AND (p_created_by IS NULL OR p_created_by = auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.custom_records r
      WHERE r.id = p_record_id
        AND r.org_id = p_org_id
        AND r.schema_id = p_schema_id
    );
$$;

ALTER FUNCTION public.can_insert_record_note(uuid, uuid, uuid, uuid) OWNER TO postgres;

CREATE POLICY record_notes_select
  ON public.record_notes FOR SELECT TO authenticated
  USING (public.can_access_record_note(id));

CREATE POLICY record_notes_insert
  ON public.record_notes FOR INSERT TO authenticated
  WITH CHECK (public.can_insert_record_note(organization_id, schema_id, record_id, created_by));

CREATE POLICY record_notes_delete
  ON public.record_notes FOR DELETE TO authenticated
  USING (public.can_access_record_note(id));

GRANT ALL ON TABLE public.record_notes TO anon;
GRANT ALL ON TABLE public.record_notes TO authenticated;
GRANT ALL ON TABLE public.record_notes TO service_role;

COMMENT ON TABLE public.record_notes IS 'Per-record notes timeline. created_by NULL = system/integration.';
