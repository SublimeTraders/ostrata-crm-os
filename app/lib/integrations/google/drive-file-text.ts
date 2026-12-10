import { composioReadDriveFileText } from "@/lib/integrations/composio/adapters/drive";

export async function readWorkspaceGoogleDriveFileText(input: {
  organizationId: string;
  fileId: string;
  composioUserId?: string | null;
  composioConnectedAccountId?: string | null;
}): Promise<
  | { ok: true; text: string; name: string; mimeType: string }
  | { ok: false; error: string }
> {
  return composioReadDriveFileText({
    organizationId: input.organizationId,
    fileId: input.fileId,
    composioConnectedAccountId: input.composioConnectedAccountId,
  });
}
