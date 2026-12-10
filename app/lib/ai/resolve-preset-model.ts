import type { LanguageModel } from "ai";

import { isAiGatewayEnabled, resolveGatewayLanguageModel } from "@/lib/ai/gateway";
import { resolvePilotLanguageModel } from "@/lib/ai/model-router";
import { normalizePilotAiModelId } from "@/lib/ai/pilot-models";
import {
  getPresetModelSlug,
  type AiQualityPreset,
  type PilotTaskTier,
} from "@/lib/ai/quality-presets";
import {
  getPlatformAiQualityPreset,
  resolveOrganizationAiQualityPreset,
} from "@/lib/ai/resolve-quality-preset";

export type ResolvedPilotModel = {
  model: LanguageModel;
  /** Verbatim id for usage recording: Gateway slug, or normalized legacy id. */
  modelId: string;
  /** Null on the legacy (flag off) path. */
  preset: AiQualityPreset | null;
  tier: PilotTaskTier | null;
};

/**
 * Dual-path model resolution for every non-chat AI call site (email drafts,
 * AI field refresh, guide, attachments, blog text, SEO, live views).
 *
 * - `AI_GATEWAY_ENABLED` on  → org (or platform) quality preset × task tier
 *   → Gateway slug from the code-owned pool.
 * - flag off → the untouched legacy per-provider resolution using the org's
 *   pinned `legacyModelId` (rollback path).
 */
export async function resolvePresetLanguageModel(input: {
  /** Omit/null for platform-scoped work (blog, SEO) → platform default preset. */
  organizationId?: string | null;
  tier: PilotTaskTier;
  /** Legacy pinned model id (org `ai_model` etc.) for the flag-off path. */
  legacyModelId?: string | null;
  /** Skip the org read when the caller already knows the effective preset. */
  preset?: AiQualityPreset;
}): Promise<ResolvedPilotModel> {
  if (!isAiGatewayEnabled()) {
    const modelId = normalizePilotAiModelId(input.legacyModelId?.trim() || "");
    return {
      model: resolvePilotLanguageModel(input.legacyModelId),
      modelId,
      preset: null,
      tier: null,
    };
  }

  const preset =
    input.preset ??
    (input.organizationId
      ? (await resolveOrganizationAiQualityPreset(input.organizationId)).preset
      : await getPlatformAiQualityPreset());

  const slug = getPresetModelSlug(preset, input.tier);
  return {
    model: resolveGatewayLanguageModel(slug),
    modelId: slug,
    preset,
    tier: input.tier,
  };
}
