import { after } from "next/server";

import { DRIVE_SYNC_FILES_PER_BATCH } from "@/lib/pilot/knowledge/drive-sync-config";
import { runWorkspaceDriveKnowledgeSync } from "@/lib/pilot/knowledge/sync-drive-knowledge";

async function drainDriveFullSync(organizationId: string): Promise<void> {
  for (let i = 0; i < 20; i += 1) {
    const result = await runWorkspaceDriveKnowledgeSync({
      organizationId,
      mode: "full",
      maxFiles: DRIVE_SYNC_FILES_PER_BATCH,
    });
    if (!result.ok || result.completed) {
      return;
    }
  }
}

/** Start Drive full-sync batches without blocking the HTTP response. */
export function triggerDriveKnowledgeSyncInBackground(
  request: Request,
  organizationId: string,
): void {
  const work = drainDriveFullSync(organizationId).catch((err) => {
    console.error("[drive-sync] background trigger", organizationId, err);
  });

  const waitUntil = (
    request as Request & { waitUntil?: (promise: Promise<unknown>) => void }
  ).waitUntil;

  if (typeof waitUntil === "function") {
    waitUntil(work);
    return;
  }

  // Route handlers / server actions: keep draining after the response.
  after(async () => {
    await work;
  });
}
