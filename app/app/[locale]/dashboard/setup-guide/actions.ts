"use server";

import { revalidatePath } from "next/cache";

import {
  loadMemberSetupProgress,
  loadSetupGuideLiveFacts,
  upsertMemberSetupProgress,
  type MemberSetupProgressRow,
} from "@/lib/setup-guide/progress";
import {
  computeTrackProgress,
  getSetupStepById,
  type SetupGuideLiveFacts,
  type SetupGuideStepId,
  type SetupGuideTrack,
} from "@/lib/setup-guide/steps";
import { createClient } from "@/lib/supabase/server";
import { isWorkspaceAdminRole } from "@/lib/workspace/membership";

export type SetupGuideActionResult =
  | {
      ok: true;
      progress: MemberSetupProgressRow;
      liveFacts: SetupGuideLiveFacts;
      isWorkspaceAdmin: boolean;
    }
  | { ok: false; error: string };

async function requireMemberContext(): Promise<
  | {
      ok: true;
      supabase: Awaited<ReturnType<typeof createClient>>;
      userId: string;
      organizationId: string;
      isWorkspaceAdmin: boolean;
    }
  | { ok: false; error: string }
> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "not_authenticated" };
  }

  const { data: membership } = await supabase
    .from("organization_members")
    .select("organization_id, role")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!membership?.organization_id) {
    return { ok: false, error: "no_membership" };
  }

  return {
    ok: true,
    supabase,
    userId: user.id,
    organizationId: membership.organization_id as string,
    isWorkspaceAdmin: isWorkspaceAdminRole(String(membership.role ?? "")),
  };
}

async function buildSuccess(
  ctx: Extract<Awaited<ReturnType<typeof requireMemberContext>>, { ok: true }>,
  progress: MemberSetupProgressRow,
  options?: { revalidate?: boolean },
): Promise<SetupGuideActionResult> {
  const liveFacts = await loadSetupGuideLiveFacts({
    organizationId: ctx.organizationId,
    userId: ctx.userId,
  });
  // `/dashboard` does not invalidate FR `/fr/tableau-de-bord/*`. Skip on tour
  // start so a stale layout payload cannot wipe client tour state after nav.
  if (options?.revalidate !== false) {
    revalidatePath("/dashboard", "layout");
    revalidatePath("/fr/tableau-de-bord", "layout");
  }
  return {
    ok: true,
    progress,
    liveFacts,
    isWorkspaceAdmin: ctx.isWorkspaceAdmin,
  };
}

export async function refreshSetupGuideSnapshotAction(): Promise<SetupGuideActionResult> {
  const ctx = await requireMemberContext();
  if (!ctx.ok) {
    return ctx;
  }

  let progress = await loadMemberSetupProgress(
    ctx.supabase,
    ctx.organizationId,
    ctx.userId,
  );
  if (!progress) {
    progress = await upsertMemberSetupProgress(
      ctx.supabase,
      ctx.organizationId,
      ctx.userId,
      {},
    );
  }
  if (!progress) {
    return { ok: false, error: "persist_failed" };
  }
  return buildSuccess(ctx, progress);
}

export async function dismissSetupGuideIntroAction(track: SetupGuideTrack): Promise<SetupGuideActionResult> {
  const ctx = await requireMemberContext();
  if (!ctx.ok) {
    return ctx;
  }
  if (track === "admin" && !ctx.isWorkspaceAdmin) {
    return { ok: false, error: "admin_required" };
  }

  const now = new Date().toISOString();
  const progress = await upsertMemberSetupProgress(
    ctx.supabase,
    ctx.organizationId,
    ctx.userId,
    {
      introSeenAt: now,
      ...(track === "admin"
        ? { adminIntroSeenAt: now }
        : { memberIntroSeenAt: now }),
      tourActive: false,
      activeTrack: null,
      activeStepId: null,
    },
  );
  if (!progress) {
    return { ok: false, error: "persist_failed" };
  }
  return buildSuccess(ctx, progress);
}

export async function startSetupGuideTourAction(input: {
  track: SetupGuideTrack;
  stepId?: SetupGuideStepId;
}): Promise<SetupGuideActionResult> {
  const ctx = await requireMemberContext();
  if (!ctx.ok) {
    return ctx;
  }
  if (input.track === "admin" && !ctx.isWorkspaceAdmin) {
    return { ok: false, error: "admin_required" };
  }

  const now = new Date().toISOString();
  const step = input.stepId ? getSetupStepById(input.stepId) : null;
  if (input.stepId && (!step || step.track !== input.track)) {
    return { ok: false, error: "invalid_step" };
  }

  const progress = await upsertMemberSetupProgress(
    ctx.supabase,
    ctx.organizationId,
    ctx.userId,
    {
      introSeenAt: now,
      ...(input.track === "admin"
        ? { adminIntroSeenAt: now }
        : { memberIntroSeenAt: now }),
      tourActive: true,
      activeTrack: input.track,
      activeStepId: step?.id ?? null,
    },
  );
  if (!progress) {
    return { ok: false, error: "persist_failed" };
  }
  return buildSuccess(ctx, progress, { revalidate: false });
}

export async function markSetupGuideStepAction(
  stepId: SetupGuideStepId,
): Promise<SetupGuideActionResult> {
  const ctx = await requireMemberContext();
  if (!ctx.ok) {
    return ctx;
  }

  const step = getSetupStepById(stepId);
  if (!step) {
    return { ok: false, error: "invalid_step" };
  }
  if (step.track === "admin" && !ctx.isWorkspaceAdmin) {
    return { ok: false, error: "admin_required" };
  }

  const existing = await loadMemberSetupProgress(
    ctx.supabase,
    ctx.organizationId,
    ctx.userId,
  );
  const marked = new Set(existing?.markedStepIds ?? []);
  marked.add(stepId);

  const progress = await upsertMemberSetupProgress(
    ctx.supabase,
    ctx.organizationId,
    ctx.userId,
    {
      // Only persist the mark — tour cursor is owned by continue/start/pause actions.
      markedStepIds: Array.from(marked),
    },
  );
  if (!progress) {
    return { ok: false, error: "persist_failed" };
  }
  return buildSuccess(ctx, progress);
}

export async function pauseSetupGuideTourAction(): Promise<SetupGuideActionResult> {
  const ctx = await requireMemberContext();
  if (!ctx.ok) {
    return ctx;
  }

  const progress = await upsertMemberSetupProgress(
    ctx.supabase,
    ctx.organizationId,
    ctx.userId,
    {
      tourActive: false,
      activeTrack: null,
      activeStepId: null,
    },
  );
  if (!progress) {
    return { ok: false, error: "persist_failed" };
  }
  return buildSuccess(ctx, progress, { revalidate: false });
}

export async function completeAdminTrackAndOpenMemberAction(): Promise<SetupGuideActionResult> {
  const ctx = await requireMemberContext();
  if (!ctx.ok) {
    return ctx;
  }
  if (!ctx.isWorkspaceAdmin) {
    return { ok: false, error: "admin_required" };
  }

  const now = new Date().toISOString();
  const existing = await loadMemberSetupProgress(
    ctx.supabase,
    ctx.organizationId,
    ctx.userId,
  );
  const liveFacts = await loadSetupGuideLiveFacts({
    organizationId: ctx.organizationId,
    userId: ctx.userId,
  });
  const adminProgress = computeTrackProgress(
    "admin",
    liveFacts,
    existing?.markedStepIds ?? [],
  );
  // Mark remaining admin educational steps so track is complete.
  const marked = new Set(existing?.markedStepIds ?? []);
  for (const step of adminProgress.incomplete) {
    marked.add(step.id);
  }

  const progress = await upsertMemberSetupProgress(
    ctx.supabase,
    ctx.organizationId,
    ctx.userId,
    {
      introSeenAt: now,
      adminIntroSeenAt: now,
      markedStepIds: Array.from(marked),
      tourActive: false,
      activeTrack: null,
      activeStepId: null,
    },
  );
  if (!progress) {
    return { ok: false, error: "persist_failed" };
  }
  return buildSuccess(ctx, progress);
}
