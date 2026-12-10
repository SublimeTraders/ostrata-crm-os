/**
 * AI quality presets — the only routing knob exposed to platform admins.
 *
 * Cheapest  → auto-route among the cheapest capable models for the task
 * Balanced  → auto-route for a cost ↔ quality tradeoff
 * Best      → auto-route among frontier / best models only
 *
 * Pools are code-owned allowlists of Vercel AI Gateway slugs
 * (`provider/model`). Flexibility = pool membership + Gateway failover —
 * never an admin model dropdown. Every slug below was verified against the
 * live Gateway catalog (`/v1/models`) on 2026-09-18.
 */

export const AI_QUALITY_PRESETS = ["cheapest", "balanced", "best"] as const;

export type AiQualityPreset = (typeof AI_QUALITY_PRESETS)[number];

/** Platform-wide fallback when the singleton row is missing. */
export const AI_QUALITY_PRESET_DEFAULT: AiQualityPreset = "balanced";

export const PILOT_TASK_TIERS = ["simple", "standard", "complex"] as const;

/** LLM-triaged difficulty of a single task/turn. */
export type PilotTaskTier = (typeof PILOT_TASK_TIERS)[number];

/** Tier used when triage times out or errs — never block the turn on triage. */
export const PILOT_TASK_TIER_FALLBACK: PilotTaskTier = "standard";

export function isAiQualityPreset(value: unknown): value is AiQualityPreset {
  return (
    typeof value === "string" &&
    (AI_QUALITY_PRESETS as readonly string[]).includes(value)
  );
}

export function normalizeAiQualityPreset(
  value: string | null | undefined,
): AiQualityPreset {
  return isAiQualityPreset(value ?? "") ? (value as AiQualityPreset) : AI_QUALITY_PRESET_DEFAULT;
}

export function isPilotTaskTier(value: unknown): value is PilotTaskTier {
  return (
    typeof value === "string" &&
    (PILOT_TASK_TIERS as readonly string[]).includes(value)
  );
}

/**
 * Language-model pools: preset × tier → ordered Gateway slugs (primary
 * first). Quota fallback = next model in the same cell, then the adjacent
 * cell (see {@link listPresetModelCandidates}).
 */
export const PRESET_LANGUAGE_POOLS: Record<
  AiQualityPreset,
  Record<PilotTaskTier, readonly string[]>
> = {
  cheapest: {
    // High-volume Gateway flash models first. Creates/updates still keep a
    // known tool-caller in the cell (gpt-5-nano / gpt-4.1-mini) because some
    // cheap flash models hallucinate success without writing.
    simple: [
      "deepseek/deepseek-v4.1-flash",
      "zai/glm-5.3-flash",
      "meta/muse-spark-1.3-contributor",
      "deepseek/deepseek-v4-flash-0731",
      "openai/gpt-5-nano",
    ],
    standard: [
      "deepseek/deepseek-v4.1-flash",
      "stepfun/step-3.7-flash",
      "zai/glm-5.3-flash",
      "openai/gpt-5-nano",
      "openai/gpt-4.1-mini",
    ],
    complex: [
      "openai/gpt-4.1-mini",
      "stepfun/step-3.7-flash",
      "deepseek/deepseek-v4.1-flash",
      "alibaba/qwen3.8-flash",
    ],
  },
  balanced: {
    simple: ["google/gemini-3.5-flash", "openai/gpt-5.4-mini"],
    standard: [
      "anthropic/claude-haiku-4.5",
      "google/gemini-3.6-flash",
      "openai/gpt-5.4",
    ],
    complex: [
      "anthropic/claude-sonnet-5",
      "openai/gpt-5.6-terra",
      "moonshotai/kimi-k3",
      "google/gemini-3.1-pro-preview",
    ],
  },
  // Frontier only — no flash/haiku in Best. Luna is already the volume
  // GPT-5.6 cheap-fast model; Sonnet 5 / Opus 4.8 are the current Claude
  // volume leaders on Gateway.
  best: {
    simple: ["openai/gpt-5.6-luna", "openai/gpt-5.6-terra"],
    standard: [
      "openai/gpt-5.6-terra",
      "anthropic/claude-sonnet-5",
      "anthropic/claude-fable-5",
    ],
    complex: [
      "anthropic/claude-opus-5",
      "anthropic/claude-opus-4.8",
      "anthropic/claude-fable-5",
      "openai/gpt-5.6-sol",
    ],
  },
};

const ADJACENT_TIER: Record<PilotTaskTier, PilotTaskTier> = {
  simple: "standard",
  standard: "simple",
  complex: "standard",
};

/**
 * Ordered candidate slugs for a preset×tier cell: the cell's own pool first,
 * then the adjacent cell as a last resort (quota-fallback redesign — replaces
 * the provider-key-filtered `listConfiguredRouterModels` chain, which is
 * meaningless under a single Gateway key).
 */
export function listPresetModelCandidates(
  preset: AiQualityPreset,
  tier: PilotTaskTier,
): string[] {
  const pool = PRESET_LANGUAGE_POOLS[preset];
  const primary = pool[tier];
  const adjacent = pool[ADJACENT_TIER[tier]];
  return [...new Set([...primary, ...adjacent])];
}

/** First (primary) slug of a preset×tier cell. */
export function getPresetModelSlug(
  preset: AiQualityPreset,
  tier: PilotTaskTier,
): string {
  return PRESET_LANGUAGE_POOLS[preset][tier][0];
}

/**
 * Model used for the triage call itself, identical for every preset. Must be
 * a non-reasoning model: reasoning models (Gemini 3.5 Flash, GPT-5.6 Luna)
 * think before answering and blow through the triage timeout.
 */
export const PILOT_TRIAGE_MODEL_SLUG = "openai/gpt-4.1-nano";

/**
 * Image pools. Gateway exposes two shapes:
 * - `image`   → dedicated image models (use `gateway.imageModel` + generateImage)
 * - `language`→ Gemini image-output language models (files in the response)
 */
export type PresetImageModel = {
  slug: string;
  kind: "image" | "language";
};

export const PRESET_IMAGE_POOLS: Record<
  AiQualityPreset,
  readonly PresetImageModel[]
> = {
  cheapest: [
    { slug: "openai/gpt-image-1-mini", kind: "image" },
    { slug: "google/gemini-3.1-flash-lite-image", kind: "language" },
  ],
  balanced: [
    { slug: "openai/gpt-image-2", kind: "image" },
    { slug: "bfl/flux-2-pro", kind: "image" },
    { slug: "google/gemini-3.1-flash-image-preview", kind: "language" },
  ],
  best: [
    { slug: "openai/gpt-image-2.5-sunburst", kind: "image" },
    { slug: "bfl/flux-2-max", kind: "image" },
    { slug: "recraft/recraft-v4-pro", kind: "image" },
  ],
};

/**
 * Live Views map their own complexity onto preset pools — with a quality
 * floor independent of the org's Cheapest preset (Qwen/nano are fine for
 * Pilot chat lookups, not for HTML/JS codegen).
 *
 * Floor rules:
 * - Never use the Cheapest pools for any live view.
 * - Interactive codegen always uses the Best complex cell (Opus / Fable / Sol)
 *   — same spirit as the legacy interactive pin on gpt-5.6-terra.
 * - Simple/standard live views use Balanced (or Best if the org is already Best).
 */
export function resolveLiveViewPresetSlug(
  preset: AiQualityPreset,
  liveViewTier: "simple" | "standard" | "interactive",
): { slug: string; tier: PilotTaskTier; effectivePreset: AiQualityPreset } {
  if (liveViewTier === "interactive") {
    return {
      slug: getPresetModelSlug("best", "complex"),
      tier: "complex",
      effectivePreset: "best",
    };
  }

  const effectivePreset: AiQualityPreset =
    preset === "cheapest" ? "balanced" : preset;
  const tier: PilotTaskTier = liveViewTier;
  return {
    slug: getPresetModelSlug(effectivePreset, tier),
    tier,
    effectivePreset,
  };
}

/**
 * Write/email tool turns need a reliable tool-caller — never stay on Cheapest
 * when those tools are in the active set (cheap flash models often claim
 * success without writing).
 */
export function floorPresetForWriteOrEmailTools(
  preset: AiQualityPreset,
  activeToolNames: readonly string[],
): AiQualityPreset {
  if (preset !== "cheapest") return preset;
  const needsFloor = activeToolNames.some(
    (name) =>
      name === "start_company_create" ||
      name === "open_email_compose" ||
      name.startsWith("create_") ||
      name.startsWith("update_") ||
      name.startsWith("delete_") ||
      name.includes("gmail") ||
      name.startsWith("send_"),
  );
  return needsFloor ? "balanced" : preset;
}

/** Human labels for preset ids (admin UI uses i18n; this is a fallback). */
export function getAiQualityPresetLabel(preset: AiQualityPreset): string {
  switch (preset) {
    case "cheapest":
      return "Cheapest";
    case "balanced":
      return "Balanced";
    case "best":
      return "Best result";
  }
}
