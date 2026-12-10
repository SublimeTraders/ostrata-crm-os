"use server";

import { revalidatePath } from "next/cache";

import {
  buildAiFieldBatchQueueFromScope,
  previewAiFieldBatchScope,
} from "@/lib/ai/build-ai-field-batch-queue";
import {
  createAiFieldBatchJob,
  getAiFieldBatchJobById,
  hasRunningAiFieldBatchJob,
  listAiFieldBatchJobsForOrg,
  markAiFieldBatchJobCancelled,
  releaseStaleAiFieldBatchJobs,
} from "@/lib/ai/ai-field-batch-jobs-db";
import type { AiFieldBatchMode } from "@/lib/ai/ai-field-batch-types";
import { getLocaleFromCookie } from "@/lib/i18n/locale";
import { ensureOrganizationAiWallet } from "@/lib/ai/ai-credits";
import { isAiQualityPreset } from "@/lib/ai/quality-presets";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";

type ModelMode = "auto" | "fixed";

const AI_AGENTS_PATH = "/dashboard/ai-and-agents";

async function prepareBatchSlot(supabase: Awaited<ReturnType<typeof createClient>>, organizationId: string) {
  await releaseStaleAiFieldBatchJobs(supabase, organizationId);
  if (await hasRunningAiFieldBatchJob(supabase, organizationId)) {
    return { ok: false as const, error: "Another AI batch job is already running." };
  }
  return { ok: true as const };
}

export async function previewAiFieldBatchScopeAction(input: {
  schemaId: string;
  mode: AiFieldBatchMode;
  createdFrom: string;
  createdTo: string;
}): Promise<
  | { ok: true; count: number; truncated: boolean }
  | { ok: false; error: string }
> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  return previewAiFieldBatchScope({
    supabase,
    organizationId: membership.organizationId,
    schemaId: input.schemaId,
    mode: input.mode,
    createdFrom: input.createdFrom,
    createdTo: input.createdTo,
  });
}

export async function createAiFieldBatchScopeAction(input: {
  schemaId: string;
  mode: AiFieldBatchMode;
  createdFrom: string;
  createdTo: string;
}): Promise<
  | { ok: true; jobId: string; totalCount: number; truncated: boolean }
  | { ok: false; error: string }
> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "Not signed in." };
  }

  const slot = await prepareBatchSlot(supabase, membership.organizationId);
  if (!slot.ok) {
    return slot;
  }

  const built = await buildAiFieldBatchQueueFromScope({
    supabase,
    organizationId: membership.organizationId,
    schemaId: input.schemaId,
    mode: input.mode,
    createdFrom: input.createdFrom,
    createdTo: input.createdTo,
  });
  if (!built.ok) {
    return built;
  }

  const jobId = await createAiFieldBatchJob(supabase, {
    organizationId: membership.organizationId,
    userId: user.id,
    mode: input.mode,
    config: built.config,
    queue: built.queue,
  });

  revalidatePath(AI_AGENTS_PATH);
  return {
    ok: true,
    jobId,
    totalCount: built.queue.length,
    truncated: built.truncated,
  };
}

export async function getAiFieldBatchJobStatusAction(jobId: string) {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  const loaded = await getAiFieldBatchJobById(supabase, membership.organizationId, jobId);
  if (!loaded) {
    return { ok: false as const, error: "Job not found." };
  }
  return { ok: true as const, job: loaded.job };
}

export async function cancelAiFieldBatchJobAction(jobId: string): Promise<
  { ok: true } | { ok: false; error: string }
> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  await markAiFieldBatchJobCancelled(supabase, jobId);
  revalidatePath(AI_AGENTS_PATH);
  return { ok: true };
}

export async function listAiFieldBatchJobsAction(limit = 15) {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  await releaseStaleAiFieldBatchJobs(supabase, membership.organizationId);
  const jobs = await listAiFieldBatchJobsForOrg(supabase, membership.organizationId, limit);
  return { ok: true as const, jobs };
}

export async function getAiFieldBatchPageLocaleAction(): Promise<string> {
  return getLocaleFromCookie();
}

export async function saveWorkspaceAiInstructionsAction(
  instructions: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  const trimmed = instructions.trim().slice(0, 8000);
  const { error } = await supabase
    .from("organizations")
    .update({
      workspace_ai_instructions: trimmed.length > 0 ? trimmed : null,
    })
    .eq("id", membership.organizationId);

  if (error) {
    return { ok: false, error: error.message };
  }
  revalidatePath(AI_AGENTS_PATH);
  return { ok: true };
}

export async function revertWorkspaceAiInstructionsAction(): Promise<
  { ok: true } | { ok: false; error: string }
> {
  return saveWorkspaceAiInstructionsAction("");
}

/**
 * Workspace admins pick their AI quality tier. `null` = inherit the platform
 * default (explicit "Platform default" option in the selector — a concrete
 * preset is stored even when it equals the current default, so a later
 * platform-default change never silently re-decides for this workspace).
 *
 * Rejected while the platform lock is set (lock lives on the service-role-only
 * wallet table, so it cannot be unset from the workspace side, and a DB
 * trigger blocks direct PostgREST preset writes while locked).
 */
export async function saveWorkspaceAiQualityPresetAction(
  preset: string | null,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const membership = await requireWorkspaceAdmin();

  const value = preset === null || preset === "" ? null : preset;
  if (value !== null && !isAiQualityPreset(value)) {
    return { ok: false, error: "Invalid quality preset." };
  }

  const wallet = await ensureOrganizationAiWallet(membership.organizationId);
  if (wallet?.presetLocked) {
    return {
      ok: false,
      error: "The AI model tier for this workspace is managed by OSTRATA.",
    };
  }

  const service = createServiceRoleClient();
  const { error } = await service
    .from("organizations")
    .update({ ai_quality_preset: value })
    .eq("id", membership.organizationId);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath(AI_AGENTS_PATH);
  return { ok: true };
}

/** Model assignment is platform-only (Admin → Organizations). Workspace Setup cannot change it. */
const MODEL_PLATFORM_OWNED_ERROR =
  "Model settings are managed by OSTRATA in Platform Admin → Organizations.";

/** @deprecated Prefer Admin → Organizations. Always rejected from workspace Setup. */
export async function saveWorkspaceAiModelAction(
  _modelId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireWorkspaceAdmin();
  return { ok: false, error: MODEL_PLATFORM_OWNED_ERROR };
}

/** @deprecated Prefer Admin → Organizations. Always rejected from workspace Setup. */
export async function saveWorkspaceRouterModelAction(_input: {
  routerModel: string | null;
  routerModelMode: ModelMode;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireWorkspaceAdmin();
  return { ok: false, error: MODEL_PLATFORM_OWNED_ERROR };
}

/** @deprecated Prefer Admin → Organizations. Always rejected from workspace Setup. */
export async function saveWorkspaceLiveViewModelAction(_input: {
  liveViewModel: string | null;
  liveViewModelMode: ModelMode;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireWorkspaceAdmin();
  return { ok: false, error: MODEL_PLATFORM_OWNED_ERROR };
}
