import { runExportJobNow } from "@/app/[locale]/dashboard/(configure)/export/actions";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { createExportJob, hasRunningExportJob } from "@/lib/export/export-jobs";
import {
  advanceExportScheduleAfterRun,
  listDueExportSchedules,
} from "@/lib/export/export-schedules";

export async function dispatchDueWorkspaceExports(): Promise<{
  dispatched: number;
  skipped: number;
  errors: string[];
}> {
  const supabase = createServiceRoleClient();
  const due = await listDueExportSchedules(supabase);
  let dispatched = 0;
  let skipped = 0;
  const errors: string[] = [];

  for (const schedule of due) {
    if (await hasRunningExportJob(supabase, schedule.organizationId)) {
      skipped += 1;
      continue;
    }

    const created = await createExportJob(supabase, {
      organizationId: schedule.organizationId,
      createdBy: schedule.updatedBy,
      trigger: "scheduled",
      config: {
        encoding: schedule.encoding,
        replaceCarriageReturns: schedule.replaceCarriageReturns,
        includeAllObjects: schedule.includeAllObjects,
        schemaIds: schedule.schemaIds,
      },
    });

    if (!created.ok) {
      errors.push(`${schedule.organizationId}: ${created.error}`);
      continue;
    }

    await advanceExportScheduleAfterRun(supabase, schedule);

    void runExportJobNow(created.jobId, {
      organizationId: schedule.organizationId,
      userId: schedule.updatedBy,
    }).catch((error) => {
      console.error("[export/dispatch]", schedule.organizationId, error);
    });

    dispatched += 1;
  }

  return { dispatched, skipped, errors };
}
