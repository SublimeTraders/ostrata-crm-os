import { generateText, Output } from "ai";
import { z } from "zod";

import { resolveGatewayLanguageModel } from "@/lib/ai/gateway";
import {
  PILOT_TASK_TIER_FALLBACK,
  PILOT_TRIAGE_MODEL_SLUG,
  type AiQualityPreset,
  type PilotTaskTier,
} from "@/lib/ai/quality-presets";
import {
  recordOrganizationAiUsage,
  usageFromAiSdkResult,
} from "@/lib/ai/record-ai-usage";
import { debitOrganizationAiCredits } from "@/lib/ai/ai-credits";

/**
 * LLM task triage — classifies a Pilot turn into simple|standard|complex so
 * the preset router can pick from the right pool cell.
 *
 * NOTE: this deliberately reverses the earlier "NO classifier pre-routing"
 * decision (see run-pilot-turn.ts). It is an LLM call, not a regex gate: the
 * main model still decides *what to do*; triage only decides *how strong a
 * model* runs the turn. On timeout or any error the turn proceeds on the
 * `standard` tier — triage can never block a turn.
 *
 * Callers start triage at the top of the turn, concurrently with tool
 * registry and system prompt assembly, so the timeout mostly overlaps work
 * the turn does anyway. Gateway p95 time-to-first-token for the triage model
 * is ~2s.
 */
export const PILOT_TRIAGE_TIMEOUT_MS = 2_500;

const TRIAGE_MAX_INPUT_CHARS = 2_000;

const triageSchema = z.object({
  tier: z.enum(["simple", "standard", "complex"]),
});

const TRIAGE_SYSTEM_PROMPT = `You classify a CRM assistant request into a difficulty tier. Reply with the tier only.

- "simple": single lookups, short factual questions, greetings, formatting, one-field reads. ("show contact X", "what's the status of deal Y")
- "standard": typical CRM work — one record create/update, a search with filters, a summary, an email draft, counts/reports over one object.
- "complex": multi-step or multi-record work — creating SEVERAL linked records in one request (contact + company + quote…), cross-object analysis, building or modifying interactive views/dashboards, long documents, anything requiring careful tool orchestration.

When unsure between two tiers, pick the higher one.`;

export type PilotTriageOutcome = "classified" | "timeout" | "error";

export type PilotTriageResult = {
  tier: PilotTaskTier;
  /** Gateway slug used for the triage call; null when triage failed/timed out. */
  triageModelId: string | null;
  timedOut: boolean;
  outcome: PilotTriageOutcome;
  latencyMs: number;
};

export async function triagePilotTaskTier(input: {
  organizationId: string;
  userText: string;
  /** Preset the turn is billed under (drives the margin on the triage call). */
  preset: AiQualityPreset;
}): Promise<PilotTriageResult> {
  const slug = PILOT_TRIAGE_MODEL_SLUG;
  const userText = input.userText.slice(0, TRIAGE_MAX_INPUT_CHARS);
  const startedAt = Date.now();

  try {
    const result = await generateText({
      model: resolveGatewayLanguageModel(slug),
      output: Output.object({ schema: triageSchema }),
      instructions: TRIAGE_SYSTEM_PROMPT,
      prompt: userText,
      abortSignal: AbortSignal.timeout(PILOT_TRIAGE_TIMEOUT_MS),
    });
    const { tier } = result.output;
    const latencyMs = Date.now() - startedAt;

    console.info("[pilot-triage]", {
      organizationId: input.organizationId,
      outcome: "classified",
      tier: tier,
      model: slug,
      latencyMs,
    });

    await debitOrganizationAiCredits({
      organizationId: input.organizationId,
      callSite: "task_triage",
      modelId: slug,
      qualityPreset: input.preset,
      usage: usageFromAiSdkResult(result),
      promptText: userText,
      completionText: tier,
    });

    void recordOrganizationAiUsage({
      organizationId: input.organizationId,
      callSite: "task_triage",
      usage: usageFromAiSdkResult(result),
      promptText: userText,
      completionText: tier,
      modelId: slug,
      qualityPreset: input.preset,
      taskTier: tier,
    });

    return {
      tier: tier,
      triageModelId: slug,
      timedOut: false,
      outcome: "classified",
      latencyMs,
    };
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    const timedOut =
      err instanceof Error &&
      (err.name === "AbortError" || err.name === "TimeoutError");
    const outcome: PilotTriageOutcome = timedOut ? "timeout" : "error";
    console.warn("[pilot-triage] fell back to standard", {
      organizationId: input.organizationId,
      outcome,
      model: slug,
      latencyMs,
      error: timedOut ? undefined : err instanceof Error ? err.message : String(err),
    });
    return {
      tier: PILOT_TASK_TIER_FALLBACK,
      triageModelId: null,
      timedOut,
      outcome,
      latencyMs,
    };
  }
}
