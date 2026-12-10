import type { PilotRecordListMeta } from "@/lib/operations/types";
import type { KnowledgeChunkHit } from "@/lib/pilot/knowledge/types";
import type { WorkspaceEntities } from "@/lib/pilot/workspace-context/entity-extract";

export type WorkspaceCrmContext = {
  meta: PilotRecordListMeta;
  summaryLines: string[];
};

export type WorkspaceDriveFileContext = {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime: string | null;
  webViewLink: string | null;
  excerpt: string | null;
};

export type WorkspaceDriveContext = {
  files: WorkspaceDriveFileContext[];
  ragChunks: KnowledgeChunkHit[];
};

export type WorkspaceCalendarEventContext = {
  id: string;
  title: string;
  start: string;
  end: string;
  location: string | null;
};

export type WorkspaceCalendarContext = {
  events: WorkspaceCalendarEventContext[];
};

export type WorkspaceGmailThreadContext = {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  date: string;
  snippet: string;
};

export type WorkspaceGmailContext = {
  messages: WorkspaceGmailThreadContext[];
};

export type WorkspaceContextBundle = {
  entities: WorkspaceEntities;
  searchQuery?: string;
  crm?: WorkspaceCrmContext;
  drive?: WorkspaceDriveContext;
  calendar?: WorkspaceCalendarContext;
  gmail?: WorkspaceGmailContext;
  retrievalMs: number;
};

export function bundleHasAnyContext(bundle: WorkspaceContextBundle): boolean {
  return Boolean(
    bundle.crm?.summaryLines.length ||
      bundle.drive?.files.length ||
      bundle.drive?.ragChunks.length ||
      bundle.calendar?.events.length ||
      bundle.gmail?.messages.length,
  );
}
