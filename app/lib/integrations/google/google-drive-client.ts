import {
  composioGetDriveItemName,
  composioSearchDrive,
} from "@/lib/integrations/composio/adapters/drive";

export type GoogleDriveSearchHit = {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime: string | null;
  webViewLink: string | null;
  excerpt: string | null;
  isFolder: boolean;
};

export async function getWorkspaceGoogleDriveItemName(input: {
  organizationId: string;
  fileId: string;
}): Promise<string | null> {
  return composioGetDriveItemName(input);
}

export async function searchWorkspaceGoogleDrive(input: {
  organizationId: string;
  query?: string;
  folderId?: string;
  maxResults?: number;
}): Promise<
  | { ok: true; files: GoogleDriveSearchHit[] }
  | { ok: false; error: string }
> {
  const result = await composioSearchDrive(input);
  if (!result.ok) {
    return { ok: false, error: result.error };
  }
  return result;
}
