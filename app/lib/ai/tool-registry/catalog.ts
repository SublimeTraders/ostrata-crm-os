import type { ToolIndexEntry, ToolRegistry } from "@/lib/ai/tool-registry/types";

const META_PRELOAD = ["load_skills", "ask_questions"] as const;

/** CRM + meta tools always sent to the model (never deferred). */
export const PILOT_PRELOADED_TOOL_NAMES = [
  ...META_PRELOAD,
  "count_records",
  "search_records",
  "get_record",
  "get_record_briefing",
  "group_by_records",
  "resolve_datetime",
  "create_record",
  "create_related_records",
  "update_record",
  "delete_record",
  "query_notes",
  "create_note",
] as const;

/** `[gmail] Fetch emails…` → `gmail`. */
function deferredGroupLabel(entry: ToolIndexEntry): string {
  return entry.description.match(/^\[([a-z0-9_-]+)\]/i)?.[1] ?? entry.category;
}

/**
 * Direct tools carry their own description in the tool definitions, so the
 * prompt only announces the deferred integration catalog (loaded on demand).
 */
export function buildToolCatalogSection(entries: ToolIndexEntry[]): string {
  const deferredByGroup = new Map<string, number>();
  for (const entry of entries) {
    if (!entry.deferred) continue;
    const group = deferredGroupLabel(entry);
    deferredByGroup.set(group, (deferredByGroup.get(group) ?? 0) + 1);
  }
  if (deferredByGroup.size === 0) return "";

  const groups = [...deferredByGroup.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([group, count]) => `${group} (${count})`)
    .join(", ");

  return [
    "## Integration tools (load on demand)",
    `Connected integrations expose more tools: ${groups}.`,
    'Prefer the built-in Gmail / Calendar / Drive tools when they fit. Otherwise call search_tools with a short English query naming the integration and action (e.g. "outlook list messages", "googledrive create folder"); matching tools become callable on the next step.',
  ].join("\n");
}

export function createToolRegistry(input: {
  entries: ToolIndexEntry[];
  preloadedNames?: string[];
}): ToolRegistry {
  const map = new Map<string, ToolIndexEntry>();
  for (const entry of input.entries) {
    map.set(entry.name, entry);
  }

  const preloadedNames = [
    ...new Set([...(input.preloadedNames ?? []), ...META_PRELOAD]),
  ].filter((name) => map.has(name) || META_PRELOAD.includes(name as (typeof META_PRELOAD)[number]));

  return {
    entries: map,
    preloadedNames,
    catalogSection: buildToolCatalogSection([...map.values()]),
  };
}

export function getToolOrThrow(
  registry: ToolRegistry,
  toolName: string,
): ToolIndexEntry {
  const entry = registry.entries.get(toolName);
  if (!entry) {
    throw new Error(`Unknown tool: ${toolName}`);
  }
  return entry;
}
