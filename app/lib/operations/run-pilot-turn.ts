import { unstable_noStore } from "next/cache";

import {
  checkOrganizationAiBudget,
  getOrganizationDailyTokenBudget,
} from "@/lib/ai/ai-budget";
import { isAiGatewayEnabled } from "@/lib/ai/gateway";
import { resolveOrganizationAiQualityPreset } from "@/lib/ai/resolve-quality-preset";
import { runPilotAiTurn } from "@/lib/ai/run-pilot-ai-turn";
import { parseGuideCommand } from "@/lib/help/parse-guide-command";
import { getAppLocale } from "@/lib/i18n/locale";
import { runGuideTurn } from "@/lib/help/run-guide-turn";
import { handlePilotMessage } from "@/lib/operations/pilot-message-handler";
import { loadPilotAccessContext } from "@/lib/operations/pilot-access-context";
import { isSlashCommand } from "@/lib/operations/parse-slash";
import type { PilotHandlerResult } from "@/lib/operations/pilot-message-handler";
import type { PilotChatThread } from "@/lib/operations/types";
import { createClient } from "@/lib/supabase/server";
import type { WorkspaceMembership } from "@/lib/workspace/membership";
import {
  pilotAiBudgetBlocked,
  pilotAiBudgetSoftWarning,
  pilotCouldntLoadWorkspaceObjects,
  pilotCreditsExhaustedAdminTelegram,
  pilotCreditsExhaustedMember,
  pilotSchemaWhichObject,
} from "@/lib/ai/pilot-ui-messages";
import { checkOrganizationAiCredits } from "@/lib/ai/ai-credits";
import { isWorkspaceAdminRole } from "@/lib/workspace/membership";
import { getWorkspaceBranding } from "@/lib/workspace/workspace-branding";

/**
 * Pilot turn pipeline — deliberately thin:
 *
 * 1. Slash commands and create-draft replies stay deterministic
 *    (handlePilotMessage) — everything a user types as a command.
 * 2. Every natural-language message goes straight to the agent loop
 *    (runPilotAiTurn): one model, the full tool registry, streaming.
 *
 * There is intentionally NO regex intent detection and NO deterministic fast
 * paths here. The model decides which tools to use. One deliberate exception
 * (Gateway path only): an LLM `generateObject` triage classifies each turn's
 * difficulty (simple|standard|complex) to pick the model strength from the
 * org's quality-preset pool — it never routes intent or gates tools, and on
 * timeout/error the turn proceeds on the `standard` tier. See runPilotAiTurn.
 */
export async function runPilotTurn(input: {
  membership: WorkspaceMembership;
  userText: string;
  thread: Pick<PilotChatThread, "messages" | "createDraft">;
  onStep?: (event: import("@/lib/ai/tool-registry/types").AgentStepEvent) => void;
}): Promise<PilotHandlerResult> {
  unstable_noStore();
  input.onStep?.({ type: "thought", label: "Planning" });

  const supabase = await createClient();

  const [{ data: org }, branding, access, dailyTokenBudget, uiLocale] =
    await Promise.all([
      supabase
        .from("organizations")
        .select(
          "ai_model, router_model, router_model_mode, workspace_ai_instructions, ai_quality_preset",
        )
        .eq("id", input.membership.organizationId)
        .maybeSingle(),
      getWorkspaceBranding(supabase, input.membership.organizationId),
      loadPilotAccessContext(),
      getOrganizationDailyTokenBudget(input.membership.organizationId),
      getAppLocale(),
    ]);

  const trimmed = input.userText.trim();
  const locale = uiLocale;

  if (!access.ok) {
    return { content: pilotCouldntLoadWorkspaceObjects(locale, access.error) };
  }

  const { visibleSchemas, allSchemas, recordPermissions } = access.context;

  if (allSchemas.length === 0) {
    return { content: pilotSchemaWhichObject("", locale, false) };
  }

  // /guide … — explicit deterministic command.
  const guideCommand = parseGuideCommand(trimmed);
  if (guideCommand) {
    return runGuideTurn({
      query: guideCommand.query,
      membership: input.membership,
      pilotName: branding.pilotName,
      locale,
    });
  }

  // Slash commands and create-draft form replies stay deterministic.
  if (isSlashCommand(trimmed) || Boolean(input.thread.createDraft)) {
    return handlePilotMessage(
      trimmed,
      input.thread as PilotChatThread,
      visibleSchemas,
      allSchemas,
      locale,
    );
  }

  const budgetStatus = await checkOrganizationAiBudget(
    input.membership.organizationId,
    dailyTokenBudget,
  );
  if (!budgetStatus.ok) {
    return { content: pilotAiBudgetBlocked(locale), createDraft: null };
  }

  // Credit wallet gate: empty wallet (or debt) blocks the AI turn. The web
  // chat re-renders copy + Top up CTA from the VIEWER's role via the meta;
  // the persisted content uses the requester's role so Telegram/API replies
  // read correctly on their own.
  const credits = await checkOrganizationAiCredits(input.membership.organizationId);
  if (!credits.ok) {
    return {
      content: isWorkspaceAdminRole(input.membership.role)
        ? pilotCreditsExhaustedAdminTelegram(locale)
        : pilotCreditsExhaustedMember(locale),
      meta: { type: "credits_exhausted" },
      createDraft: null,
    };
  }
  const budgetNote =
    budgetStatus.softWarning && budgetStatus.budget != null
      ? pilotAiBudgetSoftWarning(
          locale,
          Math.round((budgetStatus.usedTokens / budgetStatus.budget) * 100),
        )
      : "";

  // Effective quality preset (org override or platform default) — only read
  // on the Gateway path; the legacy path keeps using pinned org models.
  const qualityPreset = isAiGatewayEnabled()
    ? (
        await resolveOrganizationAiQualityPreset(
          input.membership.organizationId,
          org?.ai_quality_preset ?? null,
        )
      ).preset
    : null;

  const turn = await runPilotAiTurn({
    userText: trimmed,
    thread: input.thread,
    schemas: visibleSchemas,
    allSchemas,
    pilotModel: org?.ai_model ?? null,
    qualityPreset,
    // Fast model for lightweight subtasks (live view design).
    fastModel: org?.router_model ?? null,
    fastModelMode: org?.router_model_mode ?? "auto",
    pilotName: branding.pilotName,
    canCreate: recordPermissions.canCreate,
    canUpdate: recordPermissions.canUpdate,
    canDelete: recordPermissions.canDelete,
    recordPermissions,
    organizationId: input.membership.organizationId,
    userId: input.membership.userId,
    locale,
    onStep: input.onStep,
    workspaceInstructions:
      typeof org?.workspace_ai_instructions === "string"
        ? org.workspace_ai_instructions
        : null,
  });

  return appendBudgetNote(turn, budgetNote);
}

function appendBudgetNote(
  result: PilotHandlerResult,
  note: string,
): PilotHandlerResult {
  if (!note.trim()) {
    return result;
  }
  return {
    ...result,
    content: `${result.content}${note}`,
  };
}
