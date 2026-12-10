import { formatRecordsSnapshotForSummary } from "@/lib/operations/pilot-related-records-summary";
import { searchRecordsAcrossSchemas } from "@/lib/operations/pilot-cross-schema-search";
import { listUserGoogleCalendarEvents } from "@/lib/integrations/google/google-calendar-client";
import { searchWorkspaceGoogleDrive } from "@/lib/integrations/google/google-drive-client";
import { listUserGmailMessages } from "@/lib/integrations/google/google-gmail-client";
import { retrieveKnowledgeChunks } from "@/lib/pilot/knowledge/retrieve";
import { DRIVE_RAG_CHUNK_LIMIT } from "@/lib/pilot/knowledge/drive-sync-config";
import { upsertKnowledgeDocument } from "@/lib/pilot/knowledge/store";
import { readWorkspaceGoogleDriveFileText } from "@/lib/integrations/google/drive-file-text";
import type {
  WorkspaceCalendarContext,
  WorkspaceCrmContext,
  WorkspaceDriveContext,
  WorkspaceGmailContext,
} from "@/lib/pilot/workspace-context/types";
import {
  primarySearchPhrase,
  searchPhrasesForRetrieval,
  type WorkspaceEntities,
} from "@/lib/pilot/workspace-context/entity-extract";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

function calendarWindow(): { timeMin: string; timeMax: string } {
  const now = new Date();
  const past = new Date(now);
  past.setDate(past.getDate() - 30);
  const future = new Date(now);
  future.setDate(future.getDate() + 90);
  return { timeMin: past.toISOString(), timeMax: future.toISOString() };
}

function indexCrmRecordsInBackground(input: {
  organizationId: string;
  meta: WorkspaceCrmContext["meta"];
  schemas: CustomObjectSchemaListItem[];
}): void {
  void (async () => {
    for (const record of input.meta.records.slice(0, 20)) {
      const schema =
        input.schemas.find((s) => s.id === record.schemaId) ??
        input.schemas.find((s) => s.name === record.schemaName);
      if (!schema) {
        continue;
      }
      const line = formatRecordsSnapshotForSummary(
        { ...input.meta, records: [record] },
        input.schemas,
        1,
      );
      if (!line.trim()) {
        continue;
      }
      await upsertKnowledgeDocument({
        organizationId: input.organizationId,
        source: "crm",
        externalId: record.id,
        title: `${record.schemaName}: ${record.name}`,
        modifiedAt: record.updatedAt ?? null,
        metadata: { schemaId: record.schemaId, schemaName: record.schemaName },
        fullText: line,
      });
    }
  })().catch((err) => console.error("[knowledge] crm index", err));
}

function indexDriveFilesInBackground(input: {
  organizationId: string;
  files: WorkspaceDriveContext["files"];
}): void {
  void (async () => {
    for (const file of input.files) {
      if (file.excerpt?.includes("%PDF-")) {
        const extracted = await readWorkspaceGoogleDriveFileText({
          organizationId: input.organizationId,
          fileId: file.id,
        });
        if (!extracted.ok || !extracted.text.trim()) {
          continue;
        }
        await upsertKnowledgeDocument({
          organizationId: input.organizationId,
          source: "drive",
          externalId: file.id,
          title: extracted.name,
          mimeType: extracted.mimeType,
          sourceUrl: file.webViewLink,
          modifiedAt: file.modifiedTime,
          fullText: `${extracted.name}\n${extracted.text}`,
        });
        continue;
      }

      if (!file.excerpt?.trim()) {
        continue;
      }

      await upsertKnowledgeDocument({
        organizationId: input.organizationId,
        source: "drive",
        externalId: file.id,
        title: file.name,
        mimeType: file.mimeType,
        sourceUrl: file.webViewLink,
        modifiedAt: file.modifiedTime,
        fullText: `${file.name}\n${file.excerpt}`,
      });
    }
  })().catch((err) => console.error("[knowledge] drive index", err));
}

export async function retrieveCrmContext(input: {
  organizationId: string;
  userText: string;
  entities: WorkspaceEntities;
  schemas: CustomObjectSchemaListItem[];
}): Promise<WorkspaceCrmContext | undefined> {
  const phrase = primarySearchPhrase(input.entities);
  const userMessage = phrase
    ? `${input.userText} ${phrase}`.trim()
    : input.userText;

  const result = await searchRecordsAcrossSchemas({
    schemas: input.schemas,
    userMessage,
  });

  if (!result.ok || result.count === 0) {
    return undefined;
  }

  const summaryLines = formatRecordsSnapshotForSummary(result.meta, input.schemas, 12)
    .split("\n")
    .filter(Boolean);

  const ctx: WorkspaceCrmContext = { meta: result.meta, summaryLines };
  indexCrmRecordsInBackground({
    organizationId: input.organizationId,
    meta: result.meta,
    schemas: input.schemas,
  });
  return ctx;
}

export async function retrieveDriveContext(input: {
  organizationId: string;
  entities: WorkspaceEntities;
  driveConnected: boolean;
}): Promise<WorkspaceDriveContext | undefined> {
  if (!input.driveConnected) {
    return undefined;
  }

  const phrases = searchPhrasesForRetrieval(input.entities);
  const query = phrases[0];
  const ragQuery = phrases.join(" ");

  const [liveResult, ragChunks] = await Promise.all([
    searchWorkspaceGoogleDrive({
      organizationId: input.organizationId,
      query,
      maxResults: 6,
    }),
    ragQuery
      ? retrieveKnowledgeChunks({
          organizationId: input.organizationId,
          query: ragQuery,
          limit: DRIVE_RAG_CHUNK_LIMIT,
          source: "drive",
        })
      : Promise.resolve([]),
  ]);

  const files =
    liveResult.ok && liveResult.files.length > 0
      ? liveResult.files.map((file) => ({
          id: file.id,
          name: file.name,
          mimeType: file.mimeType,
          modifiedTime: file.modifiedTime,
          webViewLink: file.webViewLink,
          excerpt: file.excerpt,
        }))
      : [];

  if (files.length === 0 && ragChunks.length === 0) {
    return undefined;
  }

  indexDriveFilesInBackground({ organizationId: input.organizationId, files });

  return { files, ragChunks };
}

export async function retrieveCalendarContext(input: {
  organizationId: string;
  userId: string;
  entities: WorkspaceEntities;
}): Promise<WorkspaceCalendarContext | undefined> {
  const phrase = primarySearchPhrase(input.entities);
  const window = calendarWindow();

  const result = await listUserGoogleCalendarEvents({
    organizationId: input.organizationId,
    userId: input.userId,
    timeMin: window.timeMin,
    timeMax: window.timeMax,
    textQuery: phrase,
    maxResults: 8,
  });

  if (!result.ok || result.events.length === 0) {
    return undefined;
  }

  return {
    events: result.events.map((event) => ({
      id: event.id,
      title: event.summary,
      start: event.start,
      end: event.end,
      location: event.location ?? null,
    })),
  };
}

export async function retrieveGmailContext(input: {
  organizationId: string;
  userId: string;
  entities: WorkspaceEntities;
}): Promise<WorkspaceGmailContext | undefined> {
  if (!input.entities.includeGmail) {
    return undefined;
  }

  const phrase = primarySearchPhrase(input.entities);
  const query =
    input.entities.emailTokens[0] ??
    (phrase ? `"${phrase}"` : undefined);

  if (!query) {
    return undefined;
  }

  const result = await listUserGmailMessages({
    organizationId: input.organizationId,
    userId: input.userId,
    query,
    maxResults: 6,
  });

  if (!result.ok || result.messages.length === 0) {
    return undefined;
  }

  return {
    messages: result.messages.map((message) => ({
      id: message.id,
      threadId: message.threadId,
      subject: message.subject,
      from: message.from,
      date: message.date,
      snippet: message.snippet,
    })),
  };
}
