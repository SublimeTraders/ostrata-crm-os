/**
 * Default Pilot model for new workspaces and when org has no model set.
 * Must be a strong tool-calling model: the whole Pilot experience is a single
 * agent loop, so the default carries interpretation, field mapping, and tool
 * choice with no deterministic fallbacks.
 */
export const PILOT_AI_MODEL_DEFAULT = "gemini-3.5-flash" as const;

export type PilotAiProviderId = "openai" | "anthropic" | "google" | "qwen";

export type PilotAiModelOption = {
  id: string;
  label: string;
};

export type PilotAiProviderOption = {
  id: PilotAiProviderId;
  label: string;
  /** Server env var required for this provider (shown in platform admin). */
  envKey: string;
  models: readonly PilotAiModelOption[];
};

/** Catalog for platform admin: provider → model version. */
export const PILOT_AI_PROVIDERS = [
  {
    id: "openai",
    label: "OpenAI",
    envKey: "OPENAI_API_KEY",
    models: [
      { id: "gpt-5.6-luna", label: "GPT-5.6 Luna (fast / cost)" },
      { id: "gpt-5.6-terra", label: "GPT-5.6 Terra" },
      { id: "gpt-5.6-sol", label: "GPT-5.6 Sol" },
      { id: "gpt-5-nano", label: "GPT-5 Nano (fastest GPT-5)" },
      { id: "gpt-5-mini", label: "GPT-5 Mini" },
      { id: "gpt-5.4-mini", label: "GPT-5.4 Mini" },
      { id: "gpt-5.2", label: "GPT-5.2" },
      { id: "gpt-4.1-mini", label: "GPT-4.1 Mini (fast tools)" },
      { id: "gpt-4.1", label: "GPT-4.1" },
      { id: "gpt-4o-mini", label: "GPT-4o mini" },
      { id: "gpt-4o", label: "GPT-4o" },
    ],
  },
  {
    id: "anthropic",
    label: "Anthropic",
    envKey: "ANTHROPIC_API_KEY",
    models: [
      { id: "claude-haiku-4-5", label: "Claude Haiku 4.5 (fast)" },
      { id: "claude-sonnet-4-6", label: "Claude Sonnet 4.6" },
      { id: "claude-opus-4-6", label: "Claude Opus 4.6" },
      { id: "claude-fable-5", label: "Claude Fable 5" },
      { id: "claude-opus-5", label: "Claude Opus 5" },
    ],
  },
  {
    id: "google",
    label: "Google",
    envKey: "GOOGLE_GENERATIVE_AI_API_KEY",
    models: [
      { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite (fastest)" },
      { id: "gemini-3.1-flash-lite", label: "Gemini 3.1 Flash-Lite" },
      { id: "gemini-2.5-flash-lite", label: "Gemini 2.5 Flash-Lite" },
      { id: "gemini-3.5-flash", label: "Gemini 3.5 Flash" },
      { id: "gemini-3.6-flash", label: "Gemini 3.6 Flash" },
      { id: "gemini-3-flash-preview", label: "Gemini 3 Flash (preview)" },
      { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash" },
      { id: "gemini-3.1-pro-preview", label: "Gemini 3.1 Pro (preview)" },
      { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro" },
    ],
  },
  {
    id: "qwen",
    label: "Qwen (Alibaba)",
    envKey: "DASHSCOPE_API_KEY",
    models: [
      { id: "qwen3.6-flash", label: "Qwen 3.6 Flash (fast)" },
      { id: "qwen3.6-plus", label: "Qwen 3.6 Plus" },
      { id: "qwen3.7-max", label: "Qwen 3.7 Max" },
    ],
  },
] as const satisfies readonly PilotAiProviderOption[];

/** Flat list of assignable model ids (stored on organizations.ai_model). */
export const PILOT_AI_MODELS: readonly PilotAiModelId[] = [
  "gpt-5.6-luna",
  "gpt-5.6-terra",
  "gpt-5.6-sol",
  "gpt-5-nano",
  "gpt-5-mini",
  "gpt-5.4-mini",
  "gpt-5.2",
  "gpt-4.1-mini",
  "gpt-4.1",
  "gpt-4o-mini",
  "gpt-4o",
  "claude-haiku-4-5",
  "claude-sonnet-4-6",
  "claude-opus-4-6",
  "claude-fable-5",
  "claude-opus-5",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-2.5-flash-lite",
  "gemini-3.5-flash",
  "gemini-3.6-flash",
  "gemini-3-flash-preview",
  "gemini-2.5-flash",
  "gemini-3.1-pro-preview",
  "gemini-2.5-pro",
  "qwen3.6-flash",
  "qwen3.6-plus",
  "qwen3.7-max",
];

export type PilotAiModelId =
  | "gpt-5.6-luna"
  | "gpt-5.6-terra"
  | "gpt-5.6-sol"
  | "gpt-5-nano"
  | "gpt-5-mini"
  | "gpt-5.4-mini"
  | "gpt-5.2"
  | "gpt-4.1-mini"
  | "gpt-4.1"
  | "gpt-4o-mini"
  | "gpt-4o"
  | "claude-haiku-4-5"
  | "claude-sonnet-4-6"
  | "claude-opus-4-6"
  | "claude-fable-5"
  | "claude-opus-5"
  | "gemini-3.5-flash-lite"
  | "gemini-3.1-flash-lite"
  | "gemini-2.5-flash-lite"
  | "gemini-3.5-flash"
  | "gemini-3.6-flash"
  | "gemini-3-flash-preview"
  | "gemini-2.5-flash"
  | "gemini-3.1-pro-preview"
  | "gemini-2.5-pro"
  | "qwen3.6-flash"
  | "qwen3.6-plus"
  | "qwen3.7-max";

/** Retired or legacy DashScope ids → current Qwen3.6/3.7 catalog ids (Jul 2026 retirement). */
const LEGACY_QWEN_MODEL_IDS: Record<string, PilotAiModelId> = {
  "qwen-flash": "qwen3.6-flash",
  "qwen-plus": "qwen3.6-plus",
  "qwen-max": "qwen3.7-max",
  "qwen-turbo": "qwen3.6-flash",
};

const MODEL_TO_PROVIDER = new Map<string, PilotAiProviderId>(
  PILOT_AI_PROVIDERS.flatMap((p) =>
    p.models.map((m) => [m.id, p.id] as const),
  ),
);

export function isPilotAiModelId(value: string): value is PilotAiModelId {
  return (PILOT_AI_MODELS as readonly string[]).includes(value);
}

export function getPilotProviderForModel(
  modelId: string,
): PilotAiProviderId | null {
  const normalized = normalizePilotAiModelId(modelId);
  return MODEL_TO_PROVIDER.get(normalized) ?? null;
}

export function normalizePilotAiModelId(value: string): PilotAiModelId {
  const legacy = LEGACY_QWEN_MODEL_IDS[value];
  if (legacy) return legacy;
  return isPilotAiModelId(value) ? value : PILOT_AI_MODEL_DEFAULT;
}

export function getPilotProviderOption(
  providerId: PilotAiProviderId,
): PilotAiProviderOption {
  const found = PILOT_AI_PROVIDERS.find((p) => p.id === providerId);
  if (!found) {
    return PILOT_AI_PROVIDERS[0];
  }
  return found;
}

export function getPilotModelLabel(modelId: string): string {
  for (const provider of PILOT_AI_PROVIDERS) {
    const model = provider.models.find((m) => m.id === modelId);
    if (model) return model.label;
  }
  return modelId;
}
