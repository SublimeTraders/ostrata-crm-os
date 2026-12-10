import { DEFAULT_EVENT_DURATION_MS } from "@/lib/workspace/events-schema";

const WORD_NUMBERS: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
};

function parseCountToken(token: string): number | null {
  const trimmed = token.trim().toLowerCase();
  if (!trimmed) {
    return null;
  }
  const asNumber = Number.parseFloat(trimmed);
  if (!Number.isNaN(asNumber) && asNumber > 0) {
    return asNumber;
  }
  return WORD_NUMBERS[trimmed] ?? null;
}

/** Parse meeting length phrases from a user message (e.g. "1 hour", "30 min"). */
export function extractEventDurationMsFromText(text: string): number | null {
  const lower = text.toLowerCase().replace(/\s+/g, " ").trim();
  if (!lower) {
    return null;
  }

  if (/\bhalf\s*(?:an?\s*)?hours?\b/.test(lower)) {
    return 30 * 60 * 1000;
  }

  const hourMatch = lower.match(
    /\b(\d+(?:\.\d+)?|one|two|three|four|five|six|a|an)\s*(?:|-)?\s*hours?\b/,
  );
  if (hourMatch) {
    const count = parseCountToken(hourMatch[1]!);
    if (count != null) {
      return Math.round(count * 60 * 60 * 1000);
    }
  }

  const minuteMatch = lower.match(/\b(\d+)\s*(?:min(?:ute)?s?)\b/);
  if (minuteMatch) {
    const count = Number.parseInt(minuteMatch[1]!, 10);
    if (!Number.isNaN(count) && count > 0) {
      return count * 60 * 1000;
    }
  }

  return null;
}

export function resolveEventDurationMsFromText(
  text: string | undefined,
  fallbackMs: number = DEFAULT_EVENT_DURATION_MS,
): number {
  if (!text?.trim()) {
    return fallbackMs;
  }
  return extractEventDurationMsFromText(text) ?? fallbackMs;
}
