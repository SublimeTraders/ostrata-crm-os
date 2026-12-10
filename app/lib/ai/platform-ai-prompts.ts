import { PILOT_BEHAVIOR_RULES_EN } from "@/lib/ai/pilot-behavior-rules";
import { PILOT_SEARCH_RULES } from "@/lib/ai/pilot-search-rules";
import { CHAT_SYSTEM_PROMPTS } from "@/lib/ai/prompts/chat-system-prompts";
import { createClient } from "@/lib/supabase/server";
import { tryCreateServiceRoleClient } from "@/lib/supabase/try-service-role-client";

export const PLATFORM_AI_PROMPT_SECTION_KEYS = [
  "base",
  "response_format",
  "search_rules",
  "behavior",
] as const;

export type PlatformAiPromptSectionKey =
  (typeof PLATFORM_AI_PROMPT_SECTION_KEYS)[number];

export type PlatformAiPromptSection = {
  key: PlatformAiPromptSectionKey;
  /** Effective text (override or code default). */
  content: string;
  /** True when a non-empty DB override is stored. */
  isCustom: boolean;
  codeDefault: string;
};

const MAX_SECTION_LENGTH = 50_000;

export function codeDefaultForPlatformAiPromptSection(
  key: PlatformAiPromptSectionKey,
): string {
  switch (key) {
    case "base":
      return CHAT_SYSTEM_PROMPTS.BASE;
    case "response_format":
      return CHAT_SYSTEM_PROMPTS.RESPONSE_FORMAT;
    case "search_rules":
      return PILOT_SEARCH_RULES;
    case "behavior":
      return PILOT_BEHAVIOR_RULES_EN;
    default: {
      const _exhaustive: never = key;
      return _exhaustive;
    }
  }
}

export function platformAiPromptSectionLabel(
  key: PlatformAiPromptSectionKey,
): string {
  switch (key) {
    case "base":
      return "Base instructions";
    case "response_format":
      return "Response format";
    case "search_rules":
      return "Search rules";
    case "behavior":
      return "Behavior rules";
    default: {
      const _exhaustive: never = key;
      return _exhaustive;
    }
  }
}

export function platformAiPromptSectionDescription(
  key: PlatformAiPromptSectionKey,
): string {
  switch (key) {
    case "base":
      return "Plan → Skill → Learn → Execute, tool strategy, and data-efficiency rules for the agent runner.";
    case "response_format":
      return "How Pilot formats replies (markdown, length, reply language).";
    case "search_rules":
      return "CRM search / count / dossier rules injected into Operations Pilot turns.";
    case "behavior":
      return "Thread memory, Gmail/Drive exceptions, dates, and general Pilot behavior.";
    default: {
      const _exhaustive: never = key;
      return _exhaustive;
    }
  }
}

type StoredRow = {
  section_key: string;
  content: string | null;
};

async function fetchStoredRows(): Promise<StoredRow[]> {
  try {
    const service = tryCreateServiceRoleClient();
    if (!service.ok) return [];
    const { data, error } = await service.client
      .from("platform_ai_prompt_sections")
      .select("section_key, content");
    if (error) {
      console.error("[platform-ai-prompts] load", error.message);
      return [];
    }
    return (data ?? []) as StoredRow[];
  } catch (err) {
    // Table may not exist yet on environments pending migration.
    console.error("[platform-ai-prompts] load failed", err);
    return [];
  }
}

function overrideMapFromRows(
  rows: StoredRow[],
): Partial<Record<PlatformAiPromptSectionKey, string>> {
  const map: Partial<Record<PlatformAiPromptSectionKey, string>> = {};
  for (const row of rows) {
    if (!PLATFORM_AI_PROMPT_SECTION_KEYS.includes(row.section_key as PlatformAiPromptSectionKey)) {
      continue;
    }
    const trimmed = row.content?.trim() ?? "";
    if (trimmed) {
      map[row.section_key as PlatformAiPromptSectionKey] = trimmed;
    }
  }
  return map;
}

/** Effective overrides only (empty = use code). Safe when migration not applied. */
export async function loadPlatformAiPromptOverrides(): Promise<
  Partial<Record<PlatformAiPromptSectionKey, string>>
> {
  return overrideMapFromRows(await fetchStoredRows());
}

export async function listPlatformAiPromptSections(): Promise<
  PlatformAiPromptSection[]
> {
  const overrides = await loadPlatformAiPromptOverrides();
  return PLATFORM_AI_PROMPT_SECTION_KEYS.map((key) => {
    const codeDefault = codeDefaultForPlatformAiPromptSection(key);
    const override = overrides[key];
    return {
      key,
      codeDefault,
      isCustom: Boolean(override),
      content: override ?? codeDefault,
    };
  });
}

export function resolvePlatformAiPromptSection(
  key: PlatformAiPromptSectionKey,
  overrides: Partial<Record<PlatformAiPromptSectionKey, string>>,
): string {
  return overrides[key]?.trim() || codeDefaultForPlatformAiPromptSection(key);
}

export async function savePlatformAiPromptSection(input: {
  key: PlatformAiPromptSectionKey;
  content: string;
  userId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const trimmed = input.content.trim().slice(0, MAX_SECTION_LENGTH);
  const codeDefault = codeDefaultForPlatformAiPromptSection(input.key).trim();
  // Store NULL when empty or identical to code default → revert to code.
  const storeValue =
    !trimmed || trimmed === codeDefault ? null : trimmed;

  const supabase = await createClient();
  const { error } = await supabase.from("platform_ai_prompt_sections").upsert(
    {
      section_key: input.key,
      content: storeValue,
      updated_at: new Date().toISOString(),
      updated_by: input.userId,
    },
    { onConflict: "section_key" },
  );

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function revertPlatformAiPromptSection(
  key: PlatformAiPromptSectionKey,
  userId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  return savePlatformAiPromptSection({ key, content: "", userId });
}
