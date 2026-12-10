import { chunkText, hashContent } from "@/lib/pilot/knowledge/chunk-text";
import { embedTexts } from "@/lib/pilot/knowledge/embeddings";
import type { KnowledgeDocumentInput } from "@/lib/pilot/knowledge/types";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export async function upsertKnowledgeDocument(
  input: KnowledgeDocumentInput,
): Promise<{ ok: true; documentId: string } | { ok: false; error: string }> {
  const text = input.fullText.trim();
  if (!text) {
    return { ok: false, error: "No text to index." };
  }

  const contentHash = input.contentHash ?? hashContent(text);
  const supabase = createServiceRoleClient();

  const { data: existing } = await supabase
    .from("workspace_knowledge_documents")
    .select("id, content_hash")
    .eq("organization_id", input.organizationId)
    .eq("source", input.source)
    .eq("external_id", input.externalId)
    .maybeSingle();

  const now = new Date().toISOString();

  if (existing?.content_hash === contentHash) {
    // Refresh metadata (e.g. Drive account attribution) without re-embedding.
    if (input.metadata && Object.keys(input.metadata).length > 0) {
      await supabase
        .from("workspace_knowledge_documents")
        .update({ metadata: input.metadata, updated_at: now })
        .eq("id", existing.id);
    }
    return { ok: true, documentId: existing.id };
  }

  const { data: document, error: documentError } = await supabase
    .from("workspace_knowledge_documents")
    .upsert(
      {
        organization_id: input.organizationId,
        source: input.source,
        external_id: input.externalId,
        title: input.title,
        mime_type: input.mimeType ?? null,
        source_url: input.sourceUrl ?? null,
        modified_at: input.modifiedAt ?? null,
        content_hash: contentHash,
        metadata: input.metadata ?? {},
        updated_at: now,
      },
      { onConflict: "organization_id,source,external_id" },
    )
    .select("id")
    .single();

  if (documentError || !document) {
    return {
      ok: false,
      error: documentError?.message ?? "Could not upsert knowledge document.",
    };
  }

  await supabase
    .from("workspace_knowledge_chunks")
    .delete()
    .eq("document_id", document.id);

  const pieces = chunkText(text);
  const embeddings = await embedTexts(pieces);

  const rows = pieces.map((piece, index) => ({
    organization_id: input.organizationId,
    document_id: document.id,
    chunk_index: index,
    chunk_text: piece,
    embedding: embeddings?.[index] ?? null,
    token_count: Math.ceil(piece.length / 4),
  }));

  const { error: chunkError } = await supabase
    .from("workspace_knowledge_chunks")
    .insert(rows);

  if (chunkError) {
    return { ok: false, error: chunkError.message };
  }

  return { ok: true, documentId: document.id };
}

export async function deleteKnowledgeDocumentsBySource(input: {
  organizationId: string;
  source: KnowledgeDocumentInput["source"];
  externalIdsToKeep?: Set<string>;
}): Promise<void> {
  const supabase = createServiceRoleClient();

  const query = supabase
    .from("workspace_knowledge_documents")
    .select("id, external_id")
    .eq("organization_id", input.organizationId)
    .eq("source", input.source);

  const { data: rows, error } = await query;
  if (error || !rows?.length) {
    if (error) {
      console.error("[knowledge] list for delete", error);
    }
    return;
  }

  const keep = input.externalIdsToKeep;
  const toDelete =
    keep == null
      ? rows
      : rows.filter((row) => !keep.has(row.external_id as string));

  if (toDelete.length === 0) {
    return;
  }

  const ids = toDelete.map((row) => row.id as string);
  const { error: deleteError } = await supabase
    .from("workspace_knowledge_documents")
    .delete()
    .in("id", ids);

  if (deleteError) {
    console.error("[knowledge] delete documents", deleteError);
  }
}
