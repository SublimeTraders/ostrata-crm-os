"use server";

import { revalidatePath } from "next/cache";

import {
  createExportJob,
  getExportJobById,
  hasRunningExportJob,
  listExportJobsPage,
} from "@/lib/export/export-jobs";
import {
  disableExportSchedule,
  getExportSchedule,
  upsertExportSchedule,
} from "@/lib/export/export-schedules";
import { isValidExportEncoding } from "@/lib/export/export-encodings";
import { executeExportJob } from "@/lib/export/run-export-job-core";
import type { ExportJobConfig, ExportScheduleFrequency } from "@/lib/export/types";
import { WORKSPACE_EXPORTS_BUCKET } from "@/lib/export/types";
import { getLocaleFromCookie } from "@/lib/i18n/locale";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { getResolvedMemberTimezone } from "@/lib/workspace/member-timezone";
import { isWorkspaceAdminForOrganization } from "@/lib/workspace/membership";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";

function parseExportConfig(input: {
  encoding: string;
  replaceCarriageReturns: boolean;
  includeAllObjects: boolean;
  schemaIds: string[];
}): { ok: true; config: ExportJobConfig } | { ok: false; error: string } {
  if (!isValidExportEncoding(input.encoding)) {
    return { ok: false, error: "Invalid encoding." };
  }
  if (!input.includeAllObjects && input.schemaIds.length === 0) {
    return { ok: false, error: "Select at least one object to export." };
  }
  return {
    ok: true,
    config: {
      encoding: input.encoding,
      replaceCarriageReturns: input.replaceCarriageReturns,
      includeAllObjects: input.includeAllObjects,
      schemaIds: input.schemaIds,
    },
  };
}

async function resolveWorkspaceName(
  supabase: Awaited<ReturnType<typeof createClient>>,
  organizationId: string,
): Promise<string> {
  const { data } = await supabase
    .from("organizations")
    .select("name")
    .eq("id", organizationId)
    .maybeSingle();
  return (data?.name as string | undefined)?.trim() || "Workspace";
}

export async function startExportNowAction(input: {
  encoding: string;
  replaceCarriageReturns: boolean;
  includeAllObjects: boolean;
  schemaIds: string[];
}): Promise<{ ok: true; jobId: string } | { ok: false; error: string }> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "Not signed in." };
  }

  if (await hasRunningExportJob(supabase, membership.organizationId)) {
    return { ok: false, error: "Another export is already running." };
  }

  const parsed = parseExportConfig(input);
  if (!parsed.ok) {
    return parsed;
  }

  const created = await createExportJob(supabase, {
    organizationId: membership.organizationId,
    createdBy: user.id,
    trigger: "manual",
    config: parsed.config,
  });

  if (!created.ok) {
    return created;
  }

  revalidatePath("/dashboard/export");
  return created;
}

export async function saveExportScheduleAction(input: {
  enabled: boolean;
  frequency: ExportScheduleFrequency;
  dayOfWeek: number | null;
  dayOfMonth: number | null;
  preferredHour: number;
  startDate: string;
  endDate: string;
  encoding: string;
  replaceCarriageReturns: boolean;
  includeAllObjects: boolean;
  schemaIds: string[];
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "Not signed in." };
  }

  const parsed = parseExportConfig(input);
  if (!parsed.ok) {
    return parsed;
  }

  if (input.preferredHour < 0 || input.preferredHour > 23) {
    return { ok: false, error: "Invalid preferred hour." };
  }

  if (input.frequency === "weekly" && (input.dayOfWeek === null || input.dayOfWeek < 0 || input.dayOfWeek > 6)) {
    return { ok: false, error: "Select a day of the week." };
  }

  if (
    input.frequency === "monthly" &&
    (input.dayOfMonth === null || input.dayOfMonth < 1 || input.dayOfMonth > 28)
  ) {
    return { ok: false, error: "Select a day of the month (1–28)." };
  }

  const timezone = await getResolvedMemberTimezone(
    supabase,
    membership.organizationId,
    user.id,
  );

  const saved = await upsertExportSchedule(supabase, {
    organizationId: membership.organizationId,
    updatedBy: user.id,
    enabled: input.enabled,
    frequency: input.frequency,
    dayOfWeek: input.dayOfWeek,
    dayOfMonth: input.dayOfMonth,
    preferredHour: input.preferredHour,
    timezone,
    startDate: input.startDate,
    endDate: input.endDate,
    config: parsed.config,
  });

  if (!saved.ok) {
    return saved;
  }

  revalidatePath("/dashboard/export");
  return { ok: true };
}

export async function disableExportScheduleAction(): Promise<
  { ok: true } | { ok: false; error: string }
> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "Not signed in." };
  }

  await disableExportSchedule(supabase, membership.organizationId, user.id);
  revalidatePath("/dashboard/export");
  return { ok: true };
}

export async function getExportDownloadUrlAction(
  jobId: string,
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  const job = await getExportJobById(supabase, membership.organizationId, jobId);

  if (!job) {
    return { ok: false, error: "Export not found." };
  }

  if (!job.storagePath) {
    return { ok: false, error: "Download expired." };
  }

  if (job.expiresAt && new Date(job.expiresAt).getTime() <= Date.now()) {
    return { ok: false, error: "Download expired." };
  }

  const service = createServiceRoleClient();
  const { data, error } = await service.storage
    .from(WORKSPACE_EXPORTS_BUCKET)
    .createSignedUrl(job.storagePath, 60 * 15);

  if (error || !data?.signedUrl) {
    return { ok: false, error: error?.message ?? "Could not create download link." };
  }

  return { ok: true, url: data.signedUrl };
}

export async function runExportJobNow(
  jobId: string,
  context?: { organizationId?: string; userId?: string },
): Promise<{ ok: true } | { ok: false; error: string }> {
  let organizationId = context?.organizationId;
  let userId = context?.userId;
  let locale: string | null = null;
  let userEmail: string | null = null;
  let workspaceName = "Workspace";

  const service = createServiceRoleClient();

  if (!organizationId || !userId) {
    const membership = await requireWorkspaceAdmin();
    const userClient = await createClient();
    const {
      data: { user },
    } = await userClient.auth.getUser();
    if (!user) {
      return { ok: false, error: "Not signed in." };
    }
    organizationId = membership.organizationId;
    userId = user.id;
    userEmail = user.email ?? null;
    locale = await getLocaleFromCookie();
    workspaceName = await resolveWorkspaceName(userClient, organizationId);
  } else {
    const isAdmin = await isWorkspaceAdminForOrganization(service, organizationId, userId);
    if (!isAdmin) {
      return { ok: false, error: "Not authorized." };
    }

    const { data: authUser } = await service.auth.admin.getUserById(userId);
    userEmail = authUser.user?.email ?? null;
    const { data: org } = await service
      .from("organizations")
      .select("name")
      .eq("id", organizationId)
      .maybeSingle();
    workspaceName = (org?.name as string | undefined)?.trim() || "Workspace";
  }

  const result = await executeExportJob(service, {
    organizationId,
    userId,
    jobId,
    locale,
    workspaceName,
    userEmail,
  });

  revalidatePath("/dashboard/export");
  return result.ok ? { ok: true } : { ok: false, error: result.error };
}

export async function loadExportPageData(page = 1): Promise<{
  schedule: Awaited<ReturnType<typeof getExportSchedule>>;
  history: Awaited<ReturnType<typeof listExportJobsPage>>;
  timezone: string;
}> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [schedule, history, timezone] = await Promise.all([
    getExportSchedule(supabase, membership.organizationId),
    listExportJobsPage(supabase, membership.organizationId, page),
    user
      ? getResolvedMemberTimezone(supabase, membership.organizationId, user.id)
      : Promise.resolve("UTC"),
  ]);

  return { schedule, history, timezone };
}
