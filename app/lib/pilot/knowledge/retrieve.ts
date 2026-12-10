import { embedQuery } from "@/lib/pilot/knowledge/embeddings";
import type { KnowledgeChunkHit, WorkspaceKnowledgeSource } from "@/lib/pilot/knowledge/types";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

type RpcChunkRow = {
  id: string;
  document_id: string;
  chunk_index: number;
  chunk_text: string;
  similarity: number;
  source: WorkspaceKnowledgeSource;
  title: string;
  source_url: string | null;
  mime_type: string | null;
};

function mapRow(row: RpcChunkRow): KnowledgeChunkHit {
  return {
    id: row.id,
    documentId: row.document_id,
    chunkIndex: row.chunk_index,
    chunkText: row.chunk_text,
    similarity: row.similarity,
    source: row.source,
    title: row.title,
    sourceUrl: row.source_url,
    mimeType: row.mime_type,
  };
}

export async function retrieveKnowledgeChunks(input: {
  organizationId: string;
  query: string;
  limit?: number;
  source?: WorkspaceKnowledgeSource;
}): Promise<KnowledgeChunkHit[]> {
  const query = input.query.trim();
  if (!query) {
    return [];
  }

  try {
    const supabase = createServiceRoleClient();
    const limit = Math.min(Math.max(input.limit ?? 6, 1), 12);

    const embedding = await embedQuery(query);
    if (embedding) {
      const { data, error } = await supabase.rpc("match_workspace_knowledge_chunks", {
        p_organization_id: input.organizationId,
        p_query_embedding: embedding,
        p_match_count: limit,
        p_source: input.source ?? null,
      });

      if (!error && Array.isArray(data) && data.length > 0) {
        return (data as RpcChunkRow[]).map(mapRow);
      }
    }

    const { data: keywordRows, error: keywordError } = await supabase.rpc(
      "search_workspace_knowledge_chunks_text",
      {
        p_organization_id: input.organizationId,
        p_query: query,
        p_match_count: limit,
        p_source: input.source ?? null,
      },
    );

    if (keywordError || !Array.isArray(keywordRows)) {
      return [];
    }

    return (keywordRows as RpcChunkRow[]).map(mapRow);
  } catch (error) {
    console.error("[knowledge] retrieve chunks failed", error);
    return [];
  }
}
