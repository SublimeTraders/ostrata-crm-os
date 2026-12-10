-- Lot2: Plugin schema lifecycle (apply, soft-delete, undelete)

-- =============================================================================
-- Add plugin_id and deleted_at to custom_object_schemas
-- =============================================================================
ALTER TABLE public.custom_object_schemas
  ADD COLUMN IF NOT EXISTS plugin_id text REFERENCES public.plugins(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

CREATE INDEX IF NOT EXISTS custom_object_schemas_plugin_id_idx ON public.custom_object_schemas(plugin_id) WHERE plugin_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS custom_object_schemas_deleted_at_idx ON public.custom_object_schemas(deleted_at) WHERE deleted_at IS NOT NULL;

COMMENT ON COLUMN public.custom_object_schemas.plugin_id IS 'Plugin that owns this object (null = core CRM object, non-null = plugin-created).';
COMMENT ON COLUMN public.custom_object_schemas.deleted_at IS 'Soft-delete timestamp (Lot2+). When set, object and its records are hidden from UI/API.';

-- =============================================================================
-- Add plugin_id and deleted_at to custom_records
-- =============================================================================
ALTER TABLE public.custom_records
  ADD COLUMN IF NOT EXISTS plugin_id text REFERENCES public.plugins(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

CREATE INDEX IF NOT EXISTS custom_records_plugin_id_idx ON public.custom_records(plugin_id) WHERE plugin_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS custom_records_deleted_at_idx ON public.custom_records(deleted_at) WHERE deleted_at IS NOT NULL;

COMMENT ON COLUMN public.custom_records.plugin_id IS 'Plugin that owns this record (null = user-created, non-null = plugin-seeded). Records inherit plugin_id from their object or can be explicitly plugin-owned.';
COMMENT ON COLUMN public.custom_records.deleted_at IS 'Soft-delete timestamp (Lot2+). When set, record is hidden from UI/API.';

-- =============================================================================
-- Update RLS policies to exclude soft-deleted objects and records
-- =============================================================================

-- custom_object_schemas: patch org_isolation policy to exclude soft-deleted
DROP POLICY IF EXISTS org_isolation ON public.custom_object_schemas;
CREATE POLICY org_isolation ON public.custom_object_schemas
  USING (org_id = public.current_user_org_id() AND deleted_at IS NULL)
  WITH CHECK (org_id = public.current_user_org_id());

-- custom_records: patch all policies to exclude soft-deleted records
DROP POLICY IF EXISTS custom_records_select ON public.custom_records;
CREATE POLICY custom_records_select ON public.custom_records
  FOR SELECT
  TO authenticated
  USING (
    org_id = public.current_user_org_id()
    AND public.member_has_object_permission(org_id, schema_id, 'view')
    AND deleted_at IS NULL
  );

DROP POLICY IF EXISTS custom_records_insert ON public.custom_records;
CREATE POLICY custom_records_insert ON public.custom_records
  FOR INSERT
  TO authenticated
  WITH CHECK (
    org_id = public.current_user_org_id()
    AND public.member_has_object_permission(org_id, schema_id, 'create')
  );

DROP POLICY IF EXISTS custom_records_update ON public.custom_records;
CREATE POLICY custom_records_update ON public.custom_records
  FOR UPDATE
  TO authenticated
  USING (
    org_id = public.current_user_org_id()
    AND public.member_has_object_permission(org_id, schema_id, 'update')
    AND deleted_at IS NULL
  )
  WITH CHECK (
    org_id = public.current_user_org_id()
    AND public.member_has_object_permission(org_id, schema_id, 'update')
  );

DROP POLICY IF EXISTS custom_records_delete ON public.custom_records;
CREATE POLICY custom_records_delete ON public.custom_records
  FOR DELETE
  TO authenticated
  USING (
    org_id = public.current_user_org_id()
    AND public.member_has_object_permission(org_id, schema_id, 'delete')
    AND deleted_at IS NULL
  );
