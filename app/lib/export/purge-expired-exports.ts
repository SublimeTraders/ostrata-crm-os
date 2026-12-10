import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { clearExportJobStoragePath, listExpiredExportJobs } from "@/lib/export/export-jobs";
import { WORKSPACE_EXPORTS_BUCKET } from "@/lib/export/types";

export async function purgeExpiredExportFiles(): Promise<{
  purged: number;
  errors: number;
}> {
  const supabase = createServiceRoleClient();
  const expired = await listExpiredExportJobs(supabase);
  let purged = 0;
  let errors = 0;

  for (const job of expired) {
    const { error } = await supabase.storage
      .from(WORKSPACE_EXPORTS_BUCKET)
      .remove([job.storagePath]);

    if (error) {
      console.error("[export-purge] remove", job.id, error);
      errors += 1;
      continue;
    }

    await clearExportJobStoragePath(supabase, job.id);
    purged += 1;
  }

  return { purged, errors };
}
