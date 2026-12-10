import "server-only";

import { buildComposioDriveSearchQuery } from "@/lib/integrations/google/drive-query";
import type { GoogleDriveSearchHit } from "@/lib/integrations/google/google-drive-client";
import {
  buildDriveSyncListQuery,
  DRIVE_FOLDER_MIME,
} from "@/lib/pilot/knowledge/drive-sync-config";
import type { DriveFileListItem } from "@/lib/pilot/knowledge/drive-sync-list";
import { isPdfMime } from "@/lib/integrations/google/drive-text-utils";
import { extractPdfText } from "@/lib/pdf/extract-pdf-text";

import { executeComposioTool } from "../execute";
import {
  listWorkspaceComposioDriveConnections,
  type WorkspaceComposioDriveConnection,
} from "../workspace-drive-connections";

const DRIVE_ACCESS_FILTER =
  "trashed = false and ('me' in owners or sharedWithMe = true)";

const MAX_TEXT_CHARS = 50_000;

const EXPORT_MIME: Record<string, string> = {
  "application/vnd.google-apps.document": "text/plain",
  "application/vnd.google-apps.spreadsheet": "text/csv",
  "application/vnd.google-apps.presentation": "text/plain",
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function pickString(...values: unknown[]): string {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

function extractList(data: unknown): unknown[] {
  const row = asRecord(data);
  if (!row) return Array.isArray(data) ? data : [];
  for (const key of ["files", "items", "data", "response_data", "response"]) {
    const value = row[key];
    if (Array.isArray(value)) return value;
  }
  return [];
}

function extractNextPageToken(data: unknown): string | null {
  const row = asRecord(data);
  if (!row) return null;
  return (
    pickString(
      row.nextPageToken,
      row.next_page_token,
      row.pageToken,
      row.page_token,
    ) || null
  );
}

function mapFile(raw: unknown): GoogleDriveSearchHit | null {
  const row = asRecord(raw);
  if (!row) return null;
  const id = pickString(row.id, row.fileId, row.file_id);
  if (!id) return null;
  const mimeType = pickString(row.mimeType, row.mime_type) || "application/octet-stream";
  return {
    id,
    name: pickString(row.name, row.title) || id,
    mimeType,
    modifiedTime: pickString(row.modifiedTime, row.modified_time) || null,
    webViewLink: pickString(row.webViewLink, row.web_view_link, row.link) || null,
    excerpt: pickString(row.excerpt, row.description) || null,
    isFolder: mimeType === "application/vnd.google-apps.folder",
  };
}

type SyncCursor = {
  connectionIndex: number;
  pageToken: string | null;
};

export function encodeDriveSyncCursor(cursor: SyncCursor): string {
  return JSON.stringify({
    c: cursor.connectionIndex,
    t: cursor.pageToken,
  });
}

export function decodeDriveSyncCursor(raw: string | null | undefined): SyncCursor {
  if (!raw?.trim()) {
    return { connectionIndex: 0, pageToken: null };
  }
  try {
    const parsed = JSON.parse(raw) as { c?: unknown; t?: unknown };
    const connectionIndex =
      typeof parsed.c === "number" && Number.isFinite(parsed.c)
        ? Math.max(0, Math.floor(parsed.c))
        : 0;
    const pageToken =
      typeof parsed.t === "string" && parsed.t.trim() ? parsed.t : null;
    return { connectionIndex, pageToken };
  } catch {
    // Legacy opaque Google page tokens — treat as first connection page.
    return { connectionIndex: 0, pageToken: raw };
  }
}

async function findFilesOnConnection(input: {
  connection: WorkspaceComposioDriveConnection;
  q: string;
  pageSize: number;
  pageToken?: string | null;
}): Promise<
  | { ok: true; files: GoogleDriveSearchHit[]; nextPageToken: string | null }
  | { ok: false; error: string }
> {
  const args: Record<string, unknown> = {
    q: input.q,
    pageSize: input.pageSize,
    supportsAllDrives: true,
    includeItemsFromAllDrives: true,
    corpora: "allDrives",
    orderBy: "modifiedTime desc",
    fields: "nextPageToken,files(id,name,mimeType,modifiedTime,webViewLink)",
  };
  if (input.pageToken) {
    args.pageToken = input.pageToken;
  }

  const result = await executeComposioTool({
    toolSlug: "GOOGLEDRIVE_FIND_FILE",
    userId: input.connection.composioUserId,
    connectedAccountId: input.connection.composioConnectedAccountId,
    arguments: args,
  });
  const alt =
    result.ok
      ? result
      : await executeComposioTool({
          toolSlug: "GOOGLEDRIVE_LIST_FILES",
          userId: input.connection.composioUserId,
          connectedAccountId: input.connection.composioConnectedAccountId,
          arguments: args,
        });
  if (!alt.ok) {
    return { ok: false, error: alt.error ?? "Drive list failed." };
  }

  const files: GoogleDriveSearchHit[] = [];
  for (const item of extractList(alt.data)) {
    const mapped = mapFile(item);
    if (mapped) files.push(mapped);
  }
  return {
    ok: true,
    files,
    nextPageToken: extractNextPageToken(alt.data),
  };
}

export async function composioSearchDrive(input: {
  organizationId: string;
  query?: string;
  folderId?: string;
  maxResults?: number;
}): Promise<
  | { ok: true; files: GoogleDriveSearchHit[] }
  | { ok: false; error: string; needsConnect?: boolean }
> {
  const connections = await listWorkspaceComposioDriveConnections(input.organizationId);
  if (connections.length === 0) {
    return {
      ok: false,
      needsConnect: true,
      error: "Google Drive is not connected.",
    };
  }

  const built = buildComposioDriveSearchQuery({
    query: input.query,
    folderId: input.folderId,
  });
  if (!built.ok) {
    return built;
  }

  const maxResults = Math.min(Math.max(input.maxResults ?? 20, 1), 50);
  const files: GoogleDriveSearchHit[] = [];
  const seen = new Set<string>();
  const q = built.q;

  for (const connection of connections) {
    const page = await findFilesOnConnection({
      connection,
      q,
      pageSize: maxResults,
    });
    if (!page.ok) continue;
    for (const mapped of page.files) {
      if (!seen.has(mapped.id)) {
        seen.add(mapped.id);
        files.push(mapped);
      }
    }
  }

  return { ok: true, files: files.slice(0, maxResults) };
}

/**
 * Paginate across all workspace Composio Drive connections for knowledge indexing.
 * `pageToken` is an opaque composite cursor (connection index + provider page token).
 */
export async function composioListDriveFilesPage(input: {
  organizationId: string;
  pageToken?: string | null;
  modifiedAfter?: string | null;
  pageSize?: number;
}): Promise<
  | {
      ok: true;
      files: DriveFileListItem[];
      nextPageToken: string | null;
    }
  | { ok: false; error: string }
> {
  const connections = await listWorkspaceComposioDriveConnections(input.organizationId);
  if (connections.length === 0) {
    return {
      ok: false,
      error: "Google Drive is not connected for this workspace.",
    };
  }

  const pageSize = Math.min(Math.max(input.pageSize ?? 100, 1), 200);
  const q = buildDriveSyncListQuery({
    accessFilter: DRIVE_ACCESS_FILTER,
    modifiedAfter: input.modifiedAfter,
  });
  let cursor = decodeDriveSyncCursor(input.pageToken);

  while (cursor.connectionIndex < connections.length) {
    const connection = connections[cursor.connectionIndex]!;
    const page = await findFilesOnConnection({
      connection,
      q,
      pageSize,
      pageToken: cursor.pageToken,
    });
    if (!page.ok) {
      return page;
    }

    const files: DriveFileListItem[] = page.files.map((file) => ({
      id: file.id,
      name: file.name,
      mimeType: file.mimeType,
      modifiedTime: file.modifiedTime,
      webViewLink: file.webViewLink,
      isFolder: file.isFolder || file.mimeType === DRIVE_FOLDER_MIME,
      composioUserId: connection.composioUserId,
      composioConnectedAccountId: connection.composioConnectedAccountId,
    }));

    if (page.nextPageToken) {
      return {
        ok: true,
        files,
        nextPageToken: encodeDriveSyncCursor({
          connectionIndex: cursor.connectionIndex,
          pageToken: page.nextPageToken,
        }),
      };
    }

    const nextIndex = cursor.connectionIndex + 1;
    if (nextIndex >= connections.length) {
      return { ok: true, files, nextPageToken: null };
    }

    // Empty page on this connection — advance without returning empty mid-walk
    // when we can still try the next account.
    if (files.length > 0) {
      return {
        ok: true,
        files,
        nextPageToken: encodeDriveSyncCursor({
          connectionIndex: nextIndex,
          pageToken: null,
        }),
      };
    }

    cursor = { connectionIndex: nextIndex, pageToken: null };
  }

  return { ok: true, files: [], nextPageToken: null };
}

function extractDownloadedContent(data: unknown): {
  text: string | null;
  base64: string | null;
  name: string | null;
  mimeType: string | null;
} {
  const row = asRecord(data);
  if (!row) {
    if (typeof data === "string") {
      return { text: data, base64: null, name: null, mimeType: null };
    }
    return { text: null, base64: null, name: null, mimeType: null };
  }

  const nested =
    asRecord(row.downloaded_file_content) ??
    asRecord(row.downloadedFileContent) ??
    asRecord(row.file_content) ??
    asRecord(row.content) ??
    row;

  const text = pickString(
    nested.text,
    nested.content,
    nested.file_content,
    nested.data,
    row.text,
    row.content,
  );
  const base64 = pickString(
    nested.base64,
    nested.base64_content,
    nested.file_base64,
    nested.s3url ? "" : "",
    nested.data && typeof nested.data === "string" && nested.data.length > 200
      ? nested.data
      : "",
  );
  return {
    text: text || null,
    base64: base64 || null,
    name: pickString(row.name, row.file_name, nested.name) || null,
    mimeType: pickString(row.mimeType, row.mime_type, nested.mimeType) || null,
  };
}

function decodeBase64(value: string): Uint8Array | null {
  try {
    const cleaned = value.replace(/^data:[^;]+;base64,/, "").replace(/\s/g, "");
    return new Uint8Array(Buffer.from(cleaned, "base64"));
  } catch {
    return null;
  }
}

export async function composioReadDriveFileText(input: {
  organizationId: string;
  fileId: string;
  composioConnectedAccountId?: string | null;
}): Promise<
  | { ok: true; text: string; name: string; mimeType: string }
  | { ok: false; error: string }
> {
  const connections = await listWorkspaceComposioDriveConnections(
    input.organizationId,
  );
  const requestedAccountId = input.composioConnectedAccountId?.trim();
  const connection = requestedAccountId
    ? (connections.find(
        (row) => row.composioConnectedAccountId === requestedAccountId,
      ) ?? null)
    : (connections[0] ?? null);

  if (!connection) {
    return {
      ok: false,
      error: "Google Drive is not connected for this workspace.",
    };
  }

  const metaResult = await executeComposioTool({
    toolSlug: "GOOGLEDRIVE_GET_FILE_METADATA",
    userId: connection.composioUserId,
    connectedAccountId: connection.composioConnectedAccountId,
    arguments: {
      fileId: input.fileId,
      file_id: input.fileId,
      supportsAllDrives: true,
      fields: "id,name,mimeType",
    },
  });
  const metaRow = metaResult.ok ? asRecord(metaResult.data) : null;
  const name =
    pickString(metaRow?.name, metaRow?.title) ||
    input.fileId;
  const mimeType =
    pickString(metaRow?.mimeType, metaRow?.mime_type) ||
    "application/octet-stream";

  const exportMime = EXPORT_MIME[mimeType];
  const download = await executeComposioTool({
    toolSlug: "GOOGLEDRIVE_DOWNLOAD_FILE",
    userId: connection.composioUserId,
    connectedAccountId: connection.composioConnectedAccountId,
    arguments: {
      fileId: input.fileId,
      file_id: input.fileId,
      ...(exportMime ? { mime_type: exportMime } : {}),
    },
  });
  const parsed =
    download.ok
      ? download
      : await executeComposioTool({
          toolSlug: "GOOGLEDRIVE_PARSE_FILE",
          userId: connection.composioUserId,
          connectedAccountId: connection.composioConnectedAccountId,
          arguments: {
            file_id: input.fileId,
            ...(exportMime ? { mime_type: exportMime } : {}),
          },
        });

  if (!parsed.ok) {
    return { ok: false, error: parsed.error ?? "Could not download Drive file." };
  }

  const content = extractDownloadedContent(parsed.data);
  if (content.text?.trim()) {
    return {
      ok: true,
      text: content.text.trim().slice(0, MAX_TEXT_CHARS),
      name: content.name || name,
      mimeType: content.mimeType || mimeType,
    };
  }

  if (content.base64) {
    const bytes = decodeBase64(content.base64);
    if (!bytes) {
      return { ok: false, error: "Could not decode Drive file content." };
    }
    if (isPdfMime(mimeType, name)) {
      const text = (await extractPdfText(bytes)).slice(0, MAX_TEXT_CHARS);
      return { ok: true, text, name, mimeType };
    }
    if (
      mimeType ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ) {
      const mammoth = await import("mammoth");
      const result = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
      return {
        ok: true,
        text: (result.value ?? "").trim().slice(0, MAX_TEXT_CHARS),
        name,
        mimeType,
      };
    }
    if (mimeType.startsWith("text/")) {
      const text = Buffer.from(bytes).toString("utf8").trim();
      return {
        ok: true,
        text: text.slice(0, MAX_TEXT_CHARS),
        name,
        mimeType,
      };
    }
  }

  return { ok: false, error: "Unsupported or empty Drive file for indexing." };
}

export async function composioHasDriveConnection(
  organizationId: string,
): Promise<boolean> {
  const rows = await listWorkspaceComposioDriveConnections(organizationId);
  return rows.length > 0;
}

export async function composioGetDriveItemName(input: {
  organizationId: string;
  fileId: string;
}): Promise<string | null> {
  const connections = await listWorkspaceComposioDriveConnections(
    input.organizationId,
  );
  for (const connection of connections) {
    const result = await executeComposioTool({
      toolSlug: "GOOGLEDRIVE_GET_FILE_METADATA",
      userId: connection.composioUserId,
      connectedAccountId: connection.composioConnectedAccountId,
      arguments: {
        fileId: input.fileId,
        file_id: input.fileId,
        supportsAllDrives: true,
        fields: "name",
      },
    });
    if (!result.ok) continue;
    const row = asRecord(result.data);
    const name = pickString(row?.name, row?.title);
    if (name) return name;
  }
  return null;
}
