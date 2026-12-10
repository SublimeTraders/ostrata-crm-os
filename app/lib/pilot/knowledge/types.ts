export type WorkspaceKnowledgeSource = "crm" | "drive" | "gmail" | "calendar";

export type KnowledgeDocumentInput = {
  organizationId: string;
  source: WorkspaceKnowledgeSource;
  externalId: string;
  title: string;
  mimeType?: string | null;
  sourceUrl?: string | null;
  modifiedAt?: string | null;
  contentHash?: string | null;
  metadata?: Record<string, unknown>;
  fullText: string;
};

export type KnowledgeChunkHit = {
  id: string;
  documentId: string;
  chunkIndex: number;
  chunkText: string;
  similarity: number;
  source: WorkspaceKnowledgeSource;
  title: string;
  sourceUrl: string | null;
  mimeType: string | null;
};
