import { getPilotAiConfiguredProviders } from "@/lib/ai/pilot-ai-config";
import {
  getPilotProviderForModel,
  normalizePilotAiModelId,
  type PilotAiModelId,
  type PilotAiProviderId,
} from "@/lib/ai/pilot-models";

export type PilotRouterModelMode = "auto" | "fixed";

/**
 * Fast-tier models for lightweight subtasks (live view design, quota
 * fallbacks for the main agent turn), best first.
 * Qwen is last — generateObject schema mismatches are common on qwen3.6-plus.
 */
export const ROUTER_AUTO_PRIORITY: readonly PilotAiModelId[] = [
  "gemini-3.5-flash-lite",
  "gemini-2.5-flash-lite",
  "gemini-2.5-flash",
  "claude-haiku-4-5",
  "gpt-4.1-mini",
  "gpt-4o-mini",
  "qwen3.6-flash",
];

/** Fast classification models preferred when Pilot chat is on that provider. */
const ROUTER_BY_PROVIDER: Record<PilotAiProviderId, readonly PilotAiModelId[]> = {
  openai: ["gpt-4.1-mini", "gpt-5.6-luna", "gpt-5-nano", "gpt-4o-mini"],
  anthropic: ["claude-haiku-4-5", "claude-sonnet-4-6"],
  google: [
    "gemini-3.5-flash-lite",
    "gemini-2.5-flash-lite",
    "gemini-2.5-flash",
    "gemini-3-flash-preview",
  ],
  // Prefer flash over plus for structured JSON; still last resort vs other providers.
  qwen: ["qwen3.6-flash", "qwen3.6-plus"],
};

/** Classification models whose provider has an API key, best first. */
export function listConfiguredRouterModels(): PilotAiModelId[] {
  const configured = new Set(getPilotAiConfiguredProviders());
  return ROUTER_AUTO_PRIORITY.filter((modelId) => {
    const provider = getPilotProviderForModel(modelId);
    return provider != null && configured.has(provider);
  });
}

function pickFirstConfigured(
  candidates: readonly PilotAiModelId[],
  configured: Set<string>,
): PilotAiModelId | null {
  for (const modelId of candidates) {
    const provider = getPilotProviderForModel(modelId);
    if (provider && configured.has(provider)) {
      return modelId;
    }
  }
  return null;
}

/**
 * Resolve the fast model used for lightweight subtasks (live view design,
 * quota fallbacks). The main agent turn always uses the org chat model.
 * - `fixed` mode honors the platform-admin-assigned `organizations.router_model`.
 * - `auto` mode prefers a fast model from the **same provider as the org
 *   Pilot (chat) model**, except Qwen Pilot → prefer non-Qwen fast models when
 *   configured (schema reliability). Then global ROUTER_AUTO_PRIORITY, then chat model.
 */
export function resolvePilotRouterModel(input: {
  routerModel: string | null | undefined;
  routerModelMode: PilotRouterModelMode | string | null | undefined;
  /** Org chat model (`organizations.ai_model`) — used to pick same-provider router. */
  pilotModel: string | null | undefined;
}): PilotAiModelId {
  const mode = input.routerModelMode === "fixed" ? "fixed" : "auto";

  if (mode === "fixed") {
    const fixed = input.routerModel?.trim();
    if (fixed) {
      return normalizePilotAiModelId(fixed);
    }
  }

  const configured = new Set(getPilotAiConfiguredProviders());
  const pilotModelId = normalizePilotAiModelId(input.pilotModel?.trim() ?? "");
  const pilotProvider = getPilotProviderForModel(pilotModelId);

  // Qwen chat → prefer reliable structured routers from other providers first.
  if (pilotProvider === "qwen") {
    const nonQwen = pickFirstConfigured(
      ROUTER_AUTO_PRIORITY.filter((id) => getPilotProviderForModel(id) !== "qwen"),
      configured,
    );
    if (nonQwen) {
      return nonQwen;
    }
  }

  if (pilotProvider) {
    const sameProvider = pickFirstConfigured(
      ROUTER_BY_PROVIDER[pilotProvider] ?? [],
      configured,
    );
    if (sameProvider) {
      return sameProvider;
    }
  }

  const global = pickFirstConfigured(ROUTER_AUTO_PRIORITY, configured);
  if (global) {
    return global;
  }

  return pilotModelId;
}
