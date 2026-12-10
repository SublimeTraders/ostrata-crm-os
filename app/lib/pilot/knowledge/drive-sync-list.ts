import {
  buildDriveSyncListQuery,
  DRIVE_FOLDER_MIME,
} from "@/lib/pilot/knowledge/drive-sync-config";

export type DriveFileListItem = {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime: string | null;
  webViewLink: string | null;
  isFolder: boolean;
  /** Composio account that owns this listing row (for file text download). */
  composioUserId?: string;
  composioConnectedAccountId?: string;
};

export async function listDriveFilesPage(input: {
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
  const { composioListDriveFilesPage } = await import(
    "@/lib/integrations/composio/adapters/drive"
  );
  return composioListDriveFilesPage(input);
}

/** @deprecated Kept for tests that import DRIVE_FOLDER_MIME via this module historically. */
export { DRIVE_FOLDER_MIME, buildDriveSyncListQuery };
