import {
  normalizePilotAiModelId,
  type PilotAiModelId,
} from "@/lib/ai/pilot-models";
import type { LiveViewComplexityTier, LiveViewModelMode } from "@/lib/live-views/types";
import { liveViewRequestNeedsDesignVerification } from "@/lib/ai/live-view-design-modification";

const TIER_DEFAULT_MODELS: Record<LiveViewComplexityTier, PilotAiModelId> = {
  simple: "gemini-3.5-flash-lite",
  standard: "gemini-3.5-flash",
  interactive: "gpt-5.6-terra",
};

const INTERACTIVE_KEYWORDS =
  /\b(kanban|drag|drop|manage|edit|create|update|delete|real.?time|queue|board|form|g[ée]rer|modifier|cr[ée]er|supprimer|ajouter|tableau|temps\s*r[ée]el|file\s*d['’]?attente)\b/i;
const STANDARD_KEYWORDS =
  /\b(dashboard|chart|graph|kpi|metric|pie|bar|line|stage|breakdown|filter|tableau\s*de\s*bord|graphique|filtre|r[ée]partition|indicateur)\b/i;

export function classifyLiveViewComplexity(input: {
  prompt: string;
  objectCount: number;
}): LiveViewComplexityTier {
  const text = input.prompt.toLowerCase();
  if (INTERACTIVE_KEYWORDS.test(text)) {
    return "interactive";
  }
  if (liveViewRequestNeedsDesignVerification(text)) {
    return "standard";
  }
  if (input.objectCount >= 2 || STANDARD_KEYWORDS.test(text)) {
    return "standard";
  }
  return "simple";
}

export function resolveLiveViewModel(input: {
  prompt: string;
  objectCount: number;
  liveViewModel: string | null | undefined;
  liveViewModelMode: LiveViewModelMode | string | null | undefined;
  pilotModel: string | null | undefined;
}): { modelId: PilotAiModelId; tier: LiveViewComplexityTier } {
  const tier = classifyLiveViewComplexity({
    prompt: input.prompt,
    objectCount: input.objectCount,
  });

  const mode = input.liveViewModelMode === "fixed" ? "fixed" : "auto";

  if (mode === "fixed") {
    // Fixed mode honors the explicit live-view model, falling back to the
    // org's general Pilot model when none is set. Auto mode keeps tier-based
    // defaults so simple views stay on cheaper models.
    const fixed = input.liveViewModel?.trim() || input.pilotModel?.trim();
    if (fixed) {
      return {
        modelId: normalizePilotAiModelId(fixed),
        tier,
      };
    }
  }

  return {
    modelId: TIER_DEFAULT_MODELS[tier],
    tier,
  };
}
