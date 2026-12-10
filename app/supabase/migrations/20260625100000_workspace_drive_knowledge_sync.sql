-- Drive knowledge sync state for bulk + incremental RAG indexing.

CREATE TABLE IF NOT EXISTS public.workspace_drive_knowledge_sync (
  organization_id uuid PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'idle'
    CHECK (status IN ('idle', 'running', 'error')),
  mode text
    CHECK (mode IS NULL OR mode IN ('full', 'incremental')),
  page_token text,
  list_offset integer NOT NULL DEFAULT 0,
  incremental_watermark timestamptz,
  last_full_sync_at timestamptz,
  last_incremental_sync_at timestamptz,
  last_sync_finished_at timestamptz,
  files_indexed integer NOT NULL DEFAULT 0,
  files_skipped integer NOT NULL DEFAULT 0,
  files_failed integer NOT NULL DEFAULT 0,
  seen_file_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  last_error text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.workspace_drive_knowledge_sync IS
  'Progress + watermarks for workspace Google Drive → knowledge RAG sync.';

ALTER TABLE public.workspace_drive_knowledge_sync ENABLE ROW LEVEL SECURITY;

GRANT ALL ON TABLE public.workspace_drive_knowledge_sync TO service_role;
