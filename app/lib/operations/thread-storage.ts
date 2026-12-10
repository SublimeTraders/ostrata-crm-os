import type { AppLocale } from "@/i18n/config";
import { getDefaultPilotThreadTitle } from "@/lib/operations/pilot-thread-default-title";

const AUTO_TITLE_MAX = 60;

/** Derive a short thread title from the first user message (ChatGPT-style). */
export function titleFromFirstMessage(text: string, locale: AppLocale = "en"): string {
  const firstLine = (text.split("\n")[0] ?? "").trim();
  const slash = firstLine.match(/^\/([\w-]+)(?:\s+(.*))?$/);

  let candidate = "";
  if (slash) {
    const args = (slash[2] ?? "").trim();
    candidate = args || slash[1]!;
  } else {
    candidate = firstLine;
  }

  candidate = candidate.replace(/\s+/g, " ").trim();
  if (!candidate) return getDefaultPilotThreadTitle(locale);
  if (candidate.length <= AUTO_TITLE_MAX) return candidate;
  return `${candidate.slice(0, AUTO_TITLE_MAX - 1)}…`;
}
