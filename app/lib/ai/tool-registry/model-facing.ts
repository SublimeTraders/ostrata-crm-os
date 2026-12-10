import { formatMetaSnapshotForModel } from "@/lib/operations/pilot-thread-model-context";
import type { ToolExecuteResult, ToolRegistryContext } from "@/lib/ai/tool-registry/types";

const RECORD_LIST_EXTRA_NAMES_CAP = 25;

/**
 * What the model sees of a tool run. `meta` is the UI card payload (full
 * record rows, every field) and is replayed on every later step — the model
 * gets the same compact snapshot it sees for past turns instead.
 */
export function toolResultForModel(
  result: ToolExecuteResult,
  ctx: Pick<ToolRegistryContext, "schemas">,
): Record<string, unknown> {
  const out: Record<string, unknown> = { ok: result.ok, result: result.result ?? null };
  if (result.error) out.error = result.error;

  const resultMessage =
    result.result && typeof result.result === "object"
      ? (result.result as { message?: unknown }).message
      : undefined;
  if (result.userMessage && result.userMessage !== resultMessage) {
    out.user_message = result.userMessage;
  }

  if (result.meta) {
    let shown = formatMetaSnapshotForModel(result.meta, ctx.schemas);
    if (result.meta.type === "record_list" && result.meta.records.length > 5) {
      const extra = result.meta.records
        .slice(5, 5 + RECORD_LIST_EXTRA_NAMES_CAP)
        .map((record) => `${record.name} (id=${record.id})`);
      if (extra.length > 0) shown = `${shown}\nAlso shown: ${extra.join("; ")}`;
    }
    if (shown) out.shown_to_user = shown;
  }
  return out;
}

function searchWords(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 1);
}

/** `[outlook] List messages…` → `outlook`. */
function toolkitOf(description: string | undefined): string | null {
  return description?.match(/^\[([a-z0-9_-]+)\]/i)?.[1]?.toLowerCase() ?? null;
}

/**
 * Name hits outrank description hits; e.g. "outlook list messages". A query
 * naming an integration ("calendar" → googlecalendar) only searches that one,
 * so generic verbs like "list" don't pull in other toolkits.
 */
export function rankDeferredTools(
  query: string,
  tools: Array<{ name: string; description?: string }>,
): string[] {
  const words = searchWords(query);
  if (words.length === 0) return [];

  const toolkits = new Set(
    tools.map((candidate) => toolkitOf(candidate.description)).filter(Boolean) as string[],
  );
  const named = [...toolkits].filter((toolkit) =>
    words.some((word) => word.length >= 4 && toolkit.includes(word)),
  );
  const pool =
    named.length > 0
      ? tools.filter((candidate) => named.includes(toolkitOf(candidate.description) ?? ""))
      : tools;

  return pool
    .map((candidate, index) => {
      const nameWords = new Set(searchWords(candidate.name));
      const descriptionWords = new Set(searchWords(candidate.description ?? ""));
      let score = 0;
      for (const word of words) {
        if (nameWords.has(word)) score += 3;
        else if (descriptionWords.has(word)) score += 1;
      }
      return { name: candidate.name, score, index };
    })
    .filter((candidate) => candidate.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((candidate) => candidate.name);
}
