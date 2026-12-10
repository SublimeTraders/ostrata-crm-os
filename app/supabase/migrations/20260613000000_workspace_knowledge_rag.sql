-- Workspace knowledge index for Pilot RAG (CRM, Drive, Gmail snippets, Calendar).

CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

CREATE TABLE IF NOT EXISTS public.workspace_knowledge_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  source text NOT NULL CHECK (source IN ('crm', 'drive', 'gmail', 'calendar')),
  external_id text NOT NULL,
  title text NOT NULL,
  mime_type text,
  source_url text,
  modified_at timestamptz,
  content_hash text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, source, external_id)
);

CREATE INDEX IF NOT EXISTS workspace_knowledge_documents_org_source_idx
  ON public.workspace_knowledge_documents (organization_id, source);

CREATE TABLE IF NOT EXISTS public.workspace_knowledge_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  document_id uuid NOT NULL REFERENCES public.workspace_knowledge_documents(id) ON DELETE CASCADE,
  chunk_index integer NOT NULL,
  chunk_text text NOT NULL,
  embedding extensions.vector(1536),
  token_count integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (document_id, chunk_index)
);

CREATE INDEX IF NOT EXISTS workspace_knowledge_chunks_org_idx
  ON public.workspace_knowledge_chunks (organization_id);

CREATE INDEX IF NOT EXISTS workspace_knowledge_chunks_document_idx
  ON public.workspace_knowledge_chunks (document_id);

CREATE INDEX IF NOT EXISTS workspace_knowledge_chunks_embedding_hnsw_idx
  ON public.workspace_knowledge_chunks
  USING hnsw (embedding extensions.vector_cosine_ops);

CREATE INDEX IF NOT EXISTS workspace_knowledge_chunks_text_trgm_idx
  ON public.workspace_knowledge_chunks
  USING gin (chunk_text extensions.gin_trgm_ops);


CREATE OR REPLACE FUNCTION public.match_workspace_knowledge_chunks(
  p_organization_id uuid,
  p_query_embedding extensions.vector(1536),
  p_match_count integer DEFAULT 8,
  p_source text DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  document_id uuid,
  chunk_index integer,
  chunk_text text,
  similarity double precision,
  source text,
  title text,
  source_url text,
  mime_type text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
  SELECT
    c.id,
    c.document_id,
    c.chunk_index,
    c.chunk_text,
    1 - (c.embedding <=> p_query_embedding) AS similarity,
    d.source,
    d.title,
    d.source_url,
    d.mime_type
  FROM public.workspace_knowledge_chunks c
  JOIN public.workspace_knowledge_documents d ON d.id = c.document_id
  WHERE c.organization_id = p_organization_id
    AND c.embedding IS NOT NULL
    AND (p_source IS NULL OR d.source = p_source)
  ORDER BY c.embedding <=> p_query_embedding
  LIMIT GREATEST(p_match_count, 1);
$$;

CREATE OR REPLACE FUNCTION public.search_workspace_knowledge_chunks_text(
  p_organization_id uuid,
  p_query text,
  p_match_count integer DEFAULT 8,
  p_source text DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  document_id uuid,
  chunk_index integer,
  chunk_text text,
  similarity double precision,
  source text,
  title text,
  source_url text,
  mime_type text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
  SELECT
    c.id,
    c.document_id,
    c.chunk_index,
    c.chunk_text,
    similarity(c.chunk_text, p_query) AS similarity,
    d.source,
    d.title,
    d.source_url,
    d.mime_type
  FROM public.workspace_knowledge_chunks c
  JOIN public.workspace_knowledge_documents d ON d.id = c.document_id
  WHERE c.organization_id = p_organization_id
    AND c.chunk_text ILIKE ('%' || p_query || '%')
    AND (p_source IS NULL OR d.source = p_source)
  ORDER BY similarity DESC, c.created_at DESC
  LIMIT GREATEST(p_match_count, 1);
$$;

ALTER TABLE public.workspace_knowledge_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_knowledge_chunks ENABLE ROW LEVEL SECURITY;

-- Service role / backend only; members access via Pilot server actions.
CREATE POLICY workspace_knowledge_documents_service
  ON public.workspace_knowledge_documents
  FOR ALL
  USING (false)
  WITH CHECK (false);

CREATE POLICY workspace_knowledge_chunks_service
  ON public.workspace_knowledge_chunks
  FOR ALL
  USING (false)
  WITH CHECK (false);

COMMENT ON TABLE public.workspace_knowledge_documents IS
  'Indexed workspace knowledge sources for Pilot RAG (CRM records, Drive files, etc.).';

COMMENT ON TABLE public.workspace_knowledge_chunks IS
  'Text chunks with optional embeddings for workspace-scoped semantic retrieval.';
