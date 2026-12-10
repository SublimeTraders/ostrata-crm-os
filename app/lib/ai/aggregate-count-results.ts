import type { AppLocale } from "@/i18n/config";
import type { ToolRunState } from "@/lib/ai/tool-registry/types";

export type CountResultEntry = {
  objectLabel: string;
  count: number;
  truncated?: boolean;
};

/** Build the user-facing line for one or many object totals. */
export function formatAggregatedCountMessage(
  results: CountResultEntry[],
  locale: AppLocale = "en",
): string {
  if (results.length === 0) {
    return locale === "fr"
      ? "Vous avez **0** enregistrements au total."
      : "You have **0** records in total.";
  }

  if (results.length === 1) {
    const r = results[0]!;
    const plus = r.truncated ? "+" : "";
    return locale === "fr"
      ? `Vous avez **${r.count}${plus}** ${r.objectLabel} au total.`
      : `You have **${r.count}${plus}** ${r.objectLabel} in total.`;
  }

  const total = results.reduce((sum, r) => sum + r.count, 0);
  const anyTruncated = results.some((r) => r.truncated);
  const plus = anyTruncated ? "+" : "";
  const lines = results
    .slice()
    .sort((a, b) => b.count - a.count || a.objectLabel.localeCompare(b.objectLabel))
    .map((r) => `- **${r.count}${r.truncated ? "+" : ""}** ${r.objectLabel}`);

  return locale === "fr"
    ? `Vous avez **${total}${plus}** enregistrements au total :\n${lines.join("\n")}`
    : `You have **${total}${plus}** records in total:\n${lines.join("\n")}`;
}

/** Append a count tool result and refresh the authoritative assistant line. */
export function appendCountToRunState(
  state: ToolRunState,
  entry: CountResultEntry,
  locale: AppLocale = "en",
): void {
  state.countResults = [...(state.countResults ?? []), entry];
  state.countResultMessage = formatAggregatedCountMessage(state.countResults, locale);
}
