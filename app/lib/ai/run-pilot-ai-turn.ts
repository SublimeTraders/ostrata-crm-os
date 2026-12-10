import { hasToolCall, isStepCount, streamText, type ToolSet } from "ai";

import { buildPilotSystemPromptParts } from "@/lib/ai/build-pilot-system-prompt";
import {
  pilotAiNotConfigured,
  pilotCouldntCompleteRequest,
  pilotCouldntInitializeAi,
  pilotCreditsExhaustedMember,
  pilotHitError,
} from "@/lib/ai/pilot-ui-messages";
import { checkOrganizationAiCredits, debitOrganizationAiCredits } from "@/lib/ai/ai-credits";
import { getWorkspaceRegistrySettings } from "@/lib/integrations/registry/workspace-settings";
import { pilotAgentStepCap } from "@/lib/ai/ai-budget";
import { recordOrganizationAiUsage, usageFromAiSdkResult } from "@/lib/ai/record-ai-usage";
import { threadToModelMessages } from "@/lib/operations/pilot-thread-model-context";
import { formatPilotAiError } from "@/lib/ai/format-pilot-ai-error";
import { hasPilotAiConfigured, resolvePilotLanguageModel } from "@/lib/ai/model-router";
import {
  GATEWAY_PROMPT_CACHING_PROVIDER_OPTIONS,
  isAiGatewayEnabled,
  resolveGatewayLanguageModel,
} from "@/lib/ai/gateway";
import {
  AI_QUALITY_PRESET_DEFAULT,
  floorPresetForWriteOrEmailTools,
  listPresetModelCandidates,
  type AiQualityPreset,
  type PilotTaskTier,
} from "@/lib/ai/quality-presets";
import { triagePilotTaskTier } from "@/lib/ai/triage-pilot-task";
import { normalizePilotAiModelId } from "@/lib/ai/pilot-models";
import { isPilotAiQuotaError } from "@/lib/ai/pilot-ai-quota-error";
import { sanitizePilotChatText } from "@/lib/ai/sanitize-pilot-chat-text";
import { listConfiguredRouterModels } from "@/lib/ai/resolve-pilot-router-model";
import { ASK_QUESTIONS_TOOL_NAME } from "@/lib/ai/meta-tools/create-meta-tools";
import {
  buildPilotToolRegistry,
  createAgentAiSdkTools,
} from "@/lib/ai/tool-registry/build-registry";
import type { PilotRecordPermissions } from "@/lib/operations/types";
import type { ToolRegistryContext, ToolRunState } from "@/lib/ai/tool-registry/types";
import type { PilotHandlerResult } from "@/lib/operations/pilot-message-handler";
import type { PilotChatThread, PilotToolCall } from "@/lib/operations/types";
import type { AppLocale } from "@/i18n/config";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { DEFAULT_PILOT_NAME, normalizePilotName } from "@/lib/workspace/workspace-branding";
import {
  buildPilotAttachmentContext,
  isAttachmentContextRequest,
  resolveAttachmentRecordTargets,
} from "@/lib/ai/pilot-attachments";
import { isWorkspaceGoogleDriveConnected } from "@/lib/integrations/google/workspace-google-connection";
import {
  buildReplyLanguageTurnNote,
  resolveReplyLanguage,
  resolveReplyLanguageMode,
} from "@/lib/ai/user-context/build-user-context";
import { loadMemberAiPreferences } from "@/lib/ai/user-context/member-ai-preferences";
import { resolveThreadRecordContext } from "@/lib/operations/pilot-record-followup";

function dedupeToolCalls(calls: PilotToolCall[]): PilotToolCall[] {
  const seen = new Set<string>();
  return calls.filter((t) => {
    if (seen.has(t.name)) return false;
    seen.add(t.name);
    return true;
  });
}

/** Integers mentioned in prose (ignores tiny ordinals like "1." list markers). */
function extractSignificantNumbers(text: string): number[] {
  const matches = text.match(/\d[\d\s.,]*/g) ?? [];
  const numbers: number[] = [];
  for (const raw of matches) {
    const cleaned = raw.replace(/[\s,]/g, "");
    if (!cleaned || cleaned.includes(".")) continue;
    const n = Number(cleaned);
    if (!Number.isFinite(n) || n < 0) continue;
    numbers.push(n);
  }
  return numbers;
}

function toolCountNumbers(state: ToolRunState): number[] {
  const fromResults = (state.countResults ?? []).map((entry) => entry.count);
  if (fromResults.length > 0) return fromResults;
  if (typeof state.bestSearchCount === "number") return [state.bestSearchCount];
  return [];
}

/**
 * Prefer server-verified count/search/write lines over model prose that
 * invents or contradicts tool results.
 */
function buildTruthfulPilotReply(input: {
  text: string;
  askQuestionFallback: string;
  state: ToolRunState;
  locale: AppLocale;
}): string {
  const { text, askQuestionFallback, state, locale } = input;

  if (state.writeSucceeded === false) {
    return (
      state.writeResultMessage ||
      text ||
      pilotCouldntCompleteRequest(locale)
    );
  }

  const verifiedCountOrSearch =
    state.countResultMessage || state.searchResultMessage || "";
  const toolCounts = toolCountNumbers(state);
  const hasCountOrSearchTools =
    Boolean(state.countResultMessage) ||
    Boolean(state.searchResultMessage) ||
    (state.countResults?.length ?? 0) > 0;

  let content = text;

  if (hasCountOrSearchTools && verifiedCountOrSearch) {
    if (!content.trim()) {
      content = verifiedCountOrSearch;
    } else {
      const modelNumbers = extractSignificantNumbers(content);
      const statesToolCounts =
        toolCounts.length > 0 &&
        toolCounts.every((n) => modelNumbers.includes(n));
      const contradicts =
        toolCounts.length > 0 &&
        modelNumbers.length > 0 &&
        !statesToolCounts &&
        modelNumbers.some((n) => !toolCounts.includes(n));

      if (contradicts) {
        content = verifiedCountOrSearch;
      } else if (!content.includes(verifiedCountOrSearch) && !statesToolCounts) {
        const primary = toolCounts[0];
        const verifiedLine =
          primary != null
            ? locale === "fr"
              ? `Vérifié : ${primary} enregistrement${primary === 1 ? "" : "s"}.`
              : `Verified: ${primary} record${primary === 1 ? "" : "s"}.`
            : verifiedCountOrSearch;
        content = `${content.trim()}\n\n${verifiedLine}`;
      }
    }
  }

  if (state.writeSucceeded === true && state.writeResultMessage) {
    if (!content.trim()) {
      content = state.writeResultMessage;
    } else if (!content.includes(state.writeResultMessage)) {
      content = `${content.trim()}\n\n${state.writeResultMessage}`;
    }
  }

  return (
    content ||
    askQuestionFallback ||
    state.searchResultMessage ||
    state.countResultMessage ||
    state.writeResultMessage ||
    state.gmailResultMessage ||
    state.driveResultMessage ||
    state.registryResultMessage ||
    state.reportResultMessage ||
    pilotCouldntCompleteRequest(locale)
  );
}

const LOG_VALUE_MAX_CHARS = 300;

function summarizeForLog(value: unknown): string {
  let text: string;
  try {
    text = typeof value === "string" ? value : JSON.stringify(value) ?? "";
  } catch {
    text = String(value);
  }
  return text.length > LOG_VALUE_MAX_CHARS
    ? `${text.slice(0, LOG_VALUE_MAX_CHARS)}…`
    : text;
}

/** ok / count / error only — tool outputs carry full CRM records. */
function summarizeToolResultForLog(output: unknown): Record<string, unknown> | null {
  if (!output || typeof output !== "object") return null;
  const source = output as Record<string, unknown>;
  const inner =
    source.result && typeof source.result === "object"
      ? (source.result as Record<string, unknown>)
      : source;
  return {
    ok: source.ok ?? inner.ok,
    count: inner.count ?? inner.total ?? null,
    error: typeof (source.error ?? inner.error) === "string"
      ? summarizeForLog(source.error ?? inner.error)
      : null,
  };
}

/**
 * Single agent turn: the org's chat model + the full tool registry decide
 * everything. No regex gates, no intent pre-classification, no post-hoc
 * template overrides — the model's reply is the reply, and rich UI (record
 * cards, ask_questions panels, compose panel, live view links) flows from
 * tool side effects via runState.meta.
 */
export async function runPilotAiTurn(input: {
  userText: string;
  thread: Pick<PilotChatThread, "messages">;
  schemas: CustomObjectSchemaListItem[];
  allSchemas?: CustomObjectSchemaListItem[];
  pilotModel: string | null;
  pilotName?: string;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  recordPermissions?: PilotRecordPermissions;
  organizationId: string;
  userId: string;
  /** Fast model for lightweight subtasks (live view design). Raw org value. */
  fastModel?: string | null;
  /** "auto" (tiered defaults) or "fixed" (always use fastModel). */
  fastModelMode?: string | null;
  /** Effective quality preset (org override or platform default) — Gateway path. */
  qualityPreset?: AiQualityPreset | null;
  sourceThreadId?: string | null;
  workspaceContextPrompt?: string;
  locale?: AppLocale;
  onStep?: (event: import("@/lib/ai/tool-registry/types").AgentStepEvent) => void;
  workspaceInstructions?: string | null;
}): Promise<PilotHandlerResult> {
  input.onStep?.({ type: "thought", label: "Planning" });
  const locale = input.locale ?? "en";

  if (!hasPilotAiConfigured()) {
    return { content: pilotAiNotConfigured(locale) };
  }

  // Credit gate inside the executor (not only in runPilotTurn): every entry
  // point that reaches a model goes through here. Viewer-side role decides
  // the rendered copy/CTA via the meta.
  const credits = await checkOrganizationAiCredits(input.organizationId);
  if (!credits.ok) {
    return {
      content: pilotCreditsExhaustedMember(locale),
      meta: { type: "credits_exhausted" },
    };
  }

  const gatewayEnabled = isAiGatewayEnabled();

  // Started before registry/prompt assembly so the triage round-trip overlaps
  // that work. Never rejects — failures resolve to the fallback tier.
  const triagePromise = gatewayEnabled
    ? triagePilotTaskTier({
        organizationId: input.organizationId,
        userText: input.userText,
        preset: input.qualityPreset ?? AI_QUALITY_PRESET_DEFAULT,
      })
    : null;

  // Legacy (flag off) path: resolve the org's pinned model up front, exactly
  // as before the Gateway cutover. On the Gateway path model resolution
  // happens per-candidate from the preset pool below.
  let model;
  if (!gatewayEnabled) {
    try {
      model = resolvePilotLanguageModel(input.pilotModel);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : pilotCouldntInitializeAi(locale);
      return { content: message };
    }
  }

  const { memberHasProSeat } = await import("@/lib/billing/plan-entitlements");
  const { createServiceRoleClient } = await import(
    "@/lib/supabase/service-role"
  );
  const [driveConnectedRaw, hasProSeat, registrySettings, memberPreferences] =
    await Promise.all([
      isWorkspaceGoogleDriveConnected(input.organizationId),
      memberHasProSeat(
        createServiceRoleClient(),
        input.organizationId,
        input.userId,
      ),
      getWorkspaceRegistrySettings(input.organizationId),
      loadMemberAiPreferences({
        organizationId: input.organizationId,
        userId: input.userId,
      }),
    ]);
  const googleDriveConnected = driveConnectedRaw && hasProSeat;
  const registryEnabled = registrySettings.enabled;

  const state: ToolRunState = { toolCalls: [] };
  const languageInput = {
    displayName: "User",
    locale,
    currentDateLabel: "",
    timeZone: "UTC",
    preferences: memberPreferences,
  };
  const replyLanguage = resolveReplyLanguage(languageInput);
  const replyLanguageTurnNote = buildReplyLanguageTurnNote(
    replyLanguage,
    resolveReplyLanguageMode(languageInput),
  );

  const registryCtx: ToolRegistryContext = {
    organizationId: input.organizationId,
    userId: input.userId,
    schemas: input.schemas,
    allSchemas: input.allSchemas,
    locale,
    replyLanguage,
    mode: "chat",
    canCreate: input.canCreate,
    canUpdate: input.canUpdate,
    canDelete: input.canDelete,
    userMessage: input.userText,
    thread: input.thread,
    pilotModel: input.pilotModel,
    googleDriveConnected,
    registryEnabled,
    liveViewModel: input.fastModel ?? null,
    liveViewModelMode: input.fastModelMode ?? "auto",
    sourceThreadId: input.sourceThreadId,
    allowWrites: true,
    runState: state,
  };
  const registry = await buildPilotToolRegistry(registryCtx);
  const tools = createAgentAiSdkTools(
    registry,
    registryCtx,
    (toolName, displayLabel) => {
      state.toolCalls.push({ name: toolName, status: "done" });
      input.onStep?.({ type: "ran_tool", toolName, displayLabel });
    },
  );

  try {
    const recordCtx = resolveThreadRecordContext(input.thread, input.schemas);
    const attachmentTargets = await resolveAttachmentRecordTargets({
      organizationId: input.organizationId,
      userText: input.userText,
      schemas: input.schemas,
      recordContext: recordCtx,
    });
    const attachmentContext = await buildPilotAttachmentContext({
      organizationId: input.organizationId,
      userText: input.userText,
      targets: attachmentTargets,
      includeAllWhenExplicit: isAttachmentContextRequest(input.userText),
    });

    // Every tool is active, gated only by permissions — the model decides.
    // send_gmail_message stays registered for compose UI paths but is excluded
    // from the Pilot chat active tool set (prefer open_email_compose).
    const activeTools = Object.keys(tools).filter((name) => {
      if (name === "send_gmail_message") return false;
      if (name.startsWith("create_") && name !== "create_live_view" && !input.canCreate) {
        return false;
      }
      if (name === "start_company_create" && !input.canCreate) return false;
      if (name.startsWith("update_") && !input.canUpdate) return false;
      if (name.startsWith("delete_") && !input.canDelete) return false;
      if (
        (name === "search_google_drive" || name === "read_google_drive_file") &&
        !googleDriveConnected
      ) {
        return false;
      }
      return true;
    });

    const pilotName = normalizePilotName(input.pilotName ?? DEFAULT_PILOT_NAME);
    const promptParts = await buildPilotSystemPromptParts({
      organizationId: input.organizationId,
      userId: input.userId,
      schemas: input.schemas,
      thread: input.thread,
      userText: input.userText,
      pilotName,
      attachmentContext,
      workspaceContext: input.workspaceContextPrompt,
      locale,
      workspaceInstructions: input.workspaceInstructions,
      toolCatalogSection: registry.catalogSection,
      memberPreferences,
    });

    // Gateway path: LLM triage picks the tier, the preset picks the pool.
    // Quota fallback = next model in the pool cell (then adjacent cell) —
    // provider-key filtering is meaningless under a single Gateway key.
    let effectivePreset: AiQualityPreset | null = null;
    let taskTier: PilotTaskTier | null = null;
    let modelCandidates: (string | null)[];

    if (gatewayEnabled && triagePromise) {
      effectivePreset = floorPresetForWriteOrEmailTools(
        input.qualityPreset ?? AI_QUALITY_PRESET_DEFAULT,
        activeTools,
      );
      const triage = await triagePromise;
      taskTier = triage.tier;
      modelCandidates = listPresetModelCandidates(effectivePreset, taskTier);
    } else {
      // Legacy: primary model first, then configured fallbacks on quota errors.
      modelCandidates = [input.pilotModel, ...listConfiguredRouterModels()];
    }
    const maxSteps = pilotAgentStepCap(taskTier);
    const triedModels = new Set<string>();
    let streamTextBody = "";
    let usage:
      | {
          inputTokens?: number;
          outputTokens?: number;
          promptTokens?: number;
          completionTokens?: number;
        }
      | undefined;
    let usedModelId = input.pilotModel;
    let lastStreamError: unknown = null;

    for (const modelId of modelCandidates) {
      const key = (modelId?.trim() || "(default)").toLowerCase();
      if (triedModels.has(key)) continue;
      triedModels.add(key);

      let attemptModel;
      try {
        attemptModel = gatewayEnabled
          ? resolveGatewayLanguageModel(modelId as string)
          : modelId === input.pilotModel && model
            ? model
            : resolvePilotLanguageModel(modelId);
      } catch {
        continue;
      }

      state.toolCalls = [];
      state.meta = undefined;
      state.searchResultMessage = undefined;
      state.bestSearchCount = undefined;
      state.countResultMessage = undefined;
      state.countResults = undefined;
      state.reportResultMessage = undefined;
      state.writeResultMessage = undefined;
      state.gmailResultMessage = undefined;
      state.driveResultMessage = undefined;
      state.registryResultMessage = undefined;
      state.writeSucceeded = undefined;

      try {
        const streamResult = streamText({
          model: attemptModel,
          instructions: promptParts.combined,
          messages: threadToModelMessages(input.thread, input.userText, input.schemas, {
            currentTurnNote: replyLanguageTurnNote,
          }),
          tools: tools as ToolSet,
          activeTools: activeTools as Array<keyof ToolSet & string>,
          ...(gatewayEnabled
            ? { providerOptions: GATEWAY_PROMPT_CACHING_PROVIDER_OPTIONS }
            : {}),
          stopWhen: [
            hasToolCall(ASK_QUESTIONS_TOOL_NAME),
            // These render interactive UI cards — the turn ends there.
            hasToolCall("start_company_create"),
            hasToolCall("open_email_compose"),
            hasToolCall("prepare_followup_batch"),
            isStepCount(maxSteps),
          ],
          // Last allowed step must answer from what the tools already returned.
          prepareStep: ({ stepNumber }) =>
            stepNumber >= maxSteps - 1 ? { toolChoice: "none" as const } : {},
          onChunk: ({ chunk }) => {
            if (chunk.type === "text-delta") {
              input.onStep?.({ type: "text_delta", text: chunk.text });
            }
          },
          onStepEnd: (step) => {
            console.info("[pilot] agent step", {
              organizationId: input.organizationId,
              model: modelId?.trim() || "(default)",
              preset: effectivePreset,
              tier: taskTier,
              finishReason: step.finishReason,
              inputTokens: step.usage.inputTokens,
              cachedInputTokens: step.usage.inputTokenDetails.cacheReadTokens,
              outputTokens: step.usage.outputTokens,
              tools: step.toolCalls.map((call) => ({
                name: call.toolName,
                input: summarizeForLog(call.input),
                result: summarizeToolResultForLog(
                  step.toolResults.find((r) => r.toolCallId === call.toolCallId)?.output,
                ),
              })),
            });
          },
        });

        const [body, nextUsage] = await Promise.all([
          streamResult.text,
          streamResult.usage,
        ]);
        streamTextBody = body;
        usage = nextUsage;
        usedModelId = modelId;
        lastStreamError = null;
        const primaryCandidate = modelCandidates[0];
        if (modelId !== primaryCandidate) {
          console.warn("[pilot] agent turn recovered with fallback model", {
            organizationId: input.organizationId,
            primaryModel: primaryCandidate?.trim() || "(default)",
            recoveredModel: modelId?.trim() || "(default)",
            preset: effectivePreset,
            tier: taskTier,
          });
        }
        break;
      } catch (err) {
        lastStreamError = err;
        // Failed/mid-stream attempts still burn provider input tokens —
        // debit an estimate per attempt (awaited: fire-and-forget debits are
        // lost money on Vercel).
        await debitOrganizationAiCredits({
          organizationId: input.organizationId,
          callSite: "pilot_turn",
          modelId: gatewayEnabled
            ? modelId
            : normalizePilotAiModelId(modelId?.trim() || ""),
          qualityPreset: effectivePreset,
          promptText: promptParts.combined,
        });
        if (isPilotAiQuotaError(err)) {
          console.warn("[pilot] agent turn quota — trying next model", {
            organizationId: input.organizationId,
            modelId: modelId?.trim() || "(default)",
            error: formatPilotAiError(err),
          });
          continue;
        }
        throw err;
      }
    }

    if (lastStreamError) {
      throw lastStreamError;
    }

    // Credit debit — awaited and deliberately decoupled from the
    // fire-and-forget analytics write below.
    await debitOrganizationAiCredits({
      organizationId: input.organizationId,
      callSite: "pilot_turn",
      modelId: gatewayEnabled
        ? usedModelId
        : normalizePilotAiModelId(usedModelId?.trim() || ""),
      qualityPreset: effectivePreset,
      usage: usageFromAiSdkResult({ usage }),
      promptText: promptParts.combined,
      completionText: streamTextBody,
    });

    void recordOrganizationAiUsage({
      organizationId: input.organizationId,
      callSite: "pilot_turn",
      usage: usageFromAiSdkResult({ usage }),
      promptText: promptParts.combined,
      completionText: streamTextBody,
      // Gateway path stores the pool slug verbatim; legacy path records the
      // normalized catalog id that actually ran.
      modelId: gatewayEnabled
        ? usedModelId
        : normalizePilotAiModelId(usedModelId?.trim() || ""),
      qualityPreset: effectivePreset,
      taskTier,
    });

    const text = sanitizePilotChatText(streamTextBody);
    const toolCalls = dedupeToolCalls(state.toolCalls);
    const toolCallsOrUndefined = toolCalls.length > 0 ? toolCalls : undefined;

    // ask_questions stops the stream — surface the question as content when
    // the model produced no prose of its own.
    const askQuestionFallback =
      state.meta?.type === "ask_questions"
        ? state.meta.questions[0]?.question ?? ""
        : "";

    // Prefer server-verified tool lines when the model invents counts or
    // claims a write that tools already reported (or failed).
    const content = buildTruthfulPilotReply({
      text,
      askQuestionFallback,
      state,
      locale,
    });

    return {
      content,
      toolCalls: toolCallsOrUndefined,
      meta: state.meta,
      createDraft: null,
    };
  } catch (err) {
    console.error("[run-pilot-ai-turn]", err);
    const message = formatPilotAiError(err);
    return {
      content: pilotHitError(locale, message),
    };
  }
}
