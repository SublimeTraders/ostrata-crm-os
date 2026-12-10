import {
  resolveRelativeDatePhrase,
  resolveRelativeDateRangePhrase,
} from "@/lib/operations/resolve-relative-date";
import {
  addWallTimeDurationMs,
  instantToWallTimeString,
  wallTimeToInstant,
} from "@/lib/dates/timezone";
import { resolveEventDurationMsFromText } from "@/lib/operations/event-duration";
import {
  DEFAULT_EVENT_DURATION_MS,
  EVENT_END_DATETIME_FIELD,
  EVENT_START_DATETIME_FIELD,
} from "@/lib/workspace/events-schema";

export { extractEventDurationMsFromText, resolveEventDurationMsFromText } from "@/lib/operations/event-duration";

const ISO_DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATETIME_PREFIX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const DATETIME_LOCAL_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const WALL_DATETIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** Stored / API datetime in local wall time (no timezone suffix). */
export function formatLocalDateTimeString(date: Date, timeZone?: string): string {
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  if (timeZone) {
    return instantToWallTimeString(date, timeZone);
  }
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
}

/** True when the value parses to a real local datetime (ISO or supported phrases). */
export function isValidLocalDateTimeString(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) {
    return false;
  }
  const parsed = parseStoredDateTimeToDate(trimmed);
  return parsed != null && !Number.isNaN(parsed.getTime());
}

/** Value for `<input type="datetime-local" />`. */
export function formatDateTimeForDateTimeLocalInput(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    return "";
  }

  if (DATETIME_LOCAL_RE.test(trimmed)) {
    return trimmed;
  }

  if (ISO_DATETIME_PREFIX.test(trimmed)) {
    const normalized = DATETIME_LOCAL_RE.test(trimmed.slice(0, 16))
      ? trimmed.slice(0, 16)
      : trimmed.length >= 16
        ? trimmed.slice(0, 16)
        : trimmed;
    return normalized;
  }

  if (ISO_DATE_ONLY.test(trimmed)) {
    return `${trimmed}T09:00`;
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return trimmed;
  }

  return `${parsed.getFullYear()}-${pad2(parsed.getMonth() + 1)}-${pad2(parsed.getDate())}T${pad2(parsed.getHours())}:${pad2(parsed.getMinutes())}`;
}

function parseHourMinute(hour12: number, minute: number, ampm: string | undefined): {
  hour: number;
  minute: number;
} {
  let hour = hour12;
  const meridian = ampm?.trim().toLowerCase();
  if (meridian === "pm" || meridian === "p.m.") {
    if (hour < 12) {
      hour += 12;
    }
  } else if (meridian === "am" || meridian === "a.m.") {
    if (hour === 12) {
      hour = 0;
    }
  } else if (hour <= 12 && hour >= 1 && hour < 12 && !meridian) {
    // Bare hour without am/pm in scheduling context → treat as AM for 8–11, PM for 12? Default AM.
  }
  return { hour, minute };
}

const WEEKDAY_TOKEN =
  "(sunday|sun|monday|mon|tuesday|tue|tues|wednesday|wed|thursday|thu|thur|thurs|friday|fri|saturday|sat)";

/** Requires an explicit clock time (e.g. "next friday 1 pm"). Captures hour, minute, am/pm. */
const WEEKDAY_TIME_REQUIRED =
  "(?:\\s+(?:at\\s+)?)(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)\\b";

const WEEKDAY_WITH_TIME_PATTERNS: {
  re: RegExp;
  datePhrase: (weekday: string) => string;
  timeFirst?: boolean;
}[] = [
  {
    re: new RegExp(
      `\\b(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)\\b\\s+(?:on\\s+)?\\bnext\\s+week(?:\\s+on)?\\s+${WEEKDAY_TOKEN}\\b`,
      "i",
    ),
    datePhrase: (weekday) => `next week on ${weekday}`,
    timeFirst: true,
  },
  {
    re: new RegExp(
      `\\b(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)\\b\\s+(?:on\\s+)?\\bnext\\s+${WEEKDAY_TOKEN}\\b`,
      "i",
    ),
    datePhrase: (weekday) => `next ${weekday}`,
    timeFirst: true,
  },
  {
    re: new RegExp(
      `\\bnext\\s+week(?:\\s+on)?\\s+${WEEKDAY_TOKEN}\\b${WEEKDAY_TIME_REQUIRED}`,
      "i",
    ),
    datePhrase: (weekday) => `next week on ${weekday}`,
  },
  {
    re: new RegExp(`\\bnext\\s+${WEEKDAY_TOKEN}\\b${WEEKDAY_TIME_REQUIRED}`, "i"),
    datePhrase: (weekday) => `next ${weekday}`,
  },
  {
    re: new RegExp(
      `\\b(?:this\\s+)?${WEEKDAY_TOKEN}\\b${WEEKDAY_TIME_REQUIRED}`,
      "i",
    ),
    datePhrase: (weekday) => weekday,
  },
];

function resolveWeekdayPhraseWithTime(
  lower: string,
  reference: Date,
  timeZone?: string,
): string | null {
  for (const pattern of WEEKDAY_WITH_TIME_PATTERNS) {
    const match = lower.match(pattern.re);
    if (!match) {
      continue;
    }

    const timeFirst = "timeFirst" in pattern && pattern.timeFirst === true;
    const weekdayToken = (timeFirst ? match[4] : match[1])!.toLowerCase();
    const isoDate = resolveRelativeDatePhrase(pattern.datePhrase(weekdayToken), reference, timeZone);
    if (!isoDate) {
      continue;
    }

    const hour12 = Number.parseInt(timeFirst ? match[1]! : match[2]!, 10);
    const minute = Number.parseInt(match[timeFirst ? 2 : 3] ?? "0", 10);
    const meridian = match[timeFirst ? 3 : 4];
    const { hour, minute: min } = parseHourMinute(hour12, minute, meridian);
    return combineDateAndTime(isoDate, hour, min, timeZone);
  }

  return null;
}

function combineDateAndTime(
  isoDate: string,
  hour: number,
  minute: number,
  timeZone?: string,
): string {
  const [y, m, d] = isoDate.split("-").map((part) => Number.parseInt(part, 10));
  if (timeZone) {
    return `${y}-${pad2(m)}-${pad2(d)}T${pad2(hour)}:${pad2(minute)}:00`;
  }
  const date = new Date(y, m - 1, d, hour, minute, 0, 0);
  return formatLocalDateTimeString(date);
}

function reanchorYearIfStale(parsed: Date, reference: Date): Date {
  const refYear = reference.getFullYear();
  const year = parsed.getFullYear();
  if (year < refYear - 1 || year > refYear + 2) {
    return new Date(
      refYear,
      parsed.getMonth(),
      parsed.getDate(),
      parsed.getHours(),
      parsed.getMinutes(),
      0,
      0,
    );
  }
  return parsed;
}

/**
 * Parses phrases like "tomorrow 10am", "today at 3:30 PM", or "tomorrow" → local datetime string.
 */
export function resolveRelativeDateTimePhrase(
  phrase: string,
  reference: Date = new Date(),
  timeZone?: string,
): string | null {
  const trimmed = phrase.trim();
  if (!trimmed) {
    return null;
  }

  const lower = trimmed
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/\./g, "")
    .trim();

  const weekdayWithTime = resolveWeekdayPhraseWithTime(lower, reference, timeZone);
  if (weekdayWithTime) {
    return weekdayWithTime;
  }

  const french = parseFrenchHourMinute(lower);
  if (french?.hour != null) {
    const dayWord = french.dayWord ?? "today";
    const isoDate = resolveRelativeDatePhrase(dayWord, reference, timeZone);
    if (isoDate) {
      return combineDateAndTime(isoDate, french.hour, french.minute ?? 0, timeZone);
    }
  }

  let dayWord: string | undefined;
  let hourStr: string | undefined;
  let minuteStr: string | undefined;
  let ampm: string | undefined;

  const dayFirst = lower.match(
    /\b(today|tomorrow|yesterday)\b(?:\s+(?:at\s+)?)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/,
  );
  if (dayFirst) {
    dayWord = dayFirst[1];
    hourStr = dayFirst[2];
    minuteStr = dayFirst[3];
    ampm = dayFirst[4];
  } else {
    const timeFirst = lower.match(
      /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b\s+(?:on\s+)?\b(today|tomorrow|yesterday)\b/,
    );
    if (timeFirst) {
      hourStr = timeFirst[1];
      minuteStr = timeFirst[2];
      ampm = timeFirst[3];
      dayWord = timeFirst[4];
    }
  }

  if (dayWord && hourStr) {
    const isoDate = resolveRelativeDatePhrase(dayWord, reference, timeZone);
    if (!isoDate) {
      return null;
    }

    const hour12 = Number.parseInt(hourStr, 10);
    const minute = Number.parseInt(minuteStr ?? "0", 10);
    const { hour, minute: min } = parseHourMinute(hour12, minute, ampm);
    return combineDateAndTime(isoDate, hour, min, timeZone);
  }

  const dateOnly = resolveRelativeDatePhrase(lower, reference, timeZone);
  if (dateOnly) {
    return combineDateAndTime(dateOnly, 9, 0, timeZone);
  }

  const weekRange = resolveRelativeDateRangePhrase(lower, reference, timeZone);
  if (weekRange) {
    return combineDateAndTime(weekRange.from, 9, 0, timeZone);
  }

  return null;
}

export function normalizeDateTimeFieldValue(
  raw: string,
  reference: Date = new Date(),
  timeZone?: string,
): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    return trimmed;
  }

  const relative = resolveRelativeDateTimePhrase(trimmed, reference, timeZone);
  if (relative) {
    return relative;
  }

  if (timeZone && WALL_DATETIME_RE.test(trimmed)) {
    return trimmed.length === 16 ? `${trimmed}:00` : trimmed;
  }

  if (DATETIME_LOCAL_RE.test(trimmed)) {
    return `${trimmed}:00`;
  }

  if (ISO_DATE_ONLY.test(trimmed)) {
    return combineDateAndTime(trimmed, 9, 0, timeZone);
  }

  if (ISO_DATETIME_PREFIX.test(trimmed)) {
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return formatLocalDateTimeString(reanchorYearIfStale(parsed, reference), timeZone);
    }
  }

  const fallbackParsed = new Date(trimmed);
  if (!Number.isNaN(fallbackParsed.getTime())) {
    return formatLocalDateTimeString(reanchorYearIfStale(fallbackParsed, reference), timeZone);
  }

  return trimmed;
}

export function parseStoredDateTimeToDate(
  raw: string,
  fallbackHour = 9,
  timeZone?: string,
): Date | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  if (timeZone) {
    const normalized = normalizeDateTimeFieldValue(trimmed, new Date(), timeZone);
    return wallTimeToInstant(normalized, timeZone, fallbackHour);
  }

  const normalized = normalizeDateTimeFieldValue(trimmed);
  if (ISO_DATE_ONLY.test(normalized)) {
    const [y, m, d] = normalized.split("-").map((part) => Number.parseInt(part, 10));
    return new Date(y, m - 1, d, fallbackHour, 0, 0, 0);
  }

  const forParse = DATETIME_LOCAL_RE.test(normalized)
    ? `${normalized}:00`
    : normalized;
  const parsed = new Date(forParse);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed;
}

/** Fill end_datetime from start + duration when end is empty (Events). */
export function applyEventDateTimeDefaults(
  values: Record<string, string>,
  reference: Date = new Date(),
  timeZone?: string,
  durationMs: number = DEFAULT_EVENT_DURATION_MS,
): Record<string, string> {
  const next = { ...values };
  const startRaw = next[EVENT_START_DATETIME_FIELD]?.trim();
  if (!startRaw) {
    return next;
  }

  if (!next[EVENT_START_DATETIME_FIELD]?.includes("T")) {
    next[EVENT_START_DATETIME_FIELD] = normalizeDateTimeFieldValue(startRaw, reference, timeZone);
  }

  const endRaw = next[EVENT_END_DATETIME_FIELD]?.trim();
  if (endRaw) {
    next[EVENT_END_DATETIME_FIELD] = normalizeDateTimeFieldValue(endRaw, reference, timeZone);
    return next;
  }

  const startWall = next[EVENT_START_DATETIME_FIELD]?.trim();
  if (!startWall || !isValidLocalDateTimeString(startWall)) {
    delete next[EVENT_START_DATETIME_FIELD];
    return next;
  }

  const endFormatted = addWallTimeDurationMs(startWall, durationMs, timeZone);
  if (endFormatted) {
    next[EVENT_END_DATETIME_FIELD] = endFormatted;
  }
  return next;
}

const WEEKDAY_NAME =
  "sunday|sun|monday|mon|tuesday|tue|tues|wednesday|wed|thursday|thu|thur|thurs|friday|fri|saturday|sat";

const SCHEDULE_SNIPPET_PATTERNS: RegExp[] = [
  /\b(tomorrow|today|yesterday|demain|aujourd'hui|hier)\b(?:\s+(?:at|à)\s+)?\d{1,2}h(\d{2})?\b/i,
  /\b(tomorrow|today|yesterday)\b(?:\s+(?:at\s+)?)\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/i,
  /\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b\s+(?:on\s+)?\b(tomorrow|today|yesterday)\b/i,
  new RegExp(
    `\\b\\d{1,2}(?::\\d{2})?\\s*(?:am|pm)\\b\\s+(?:on\\s+)?\\bnext\\s+week(?:\\s+on)?\\s+(?:${WEEKDAY_NAME})\\b`,
    "i",
  ),
  new RegExp(
    `\\b\\d{1,2}(?::\\d{2})?\\s*(?:am|pm)\\b\\s+(?:on\\s+)?\\bnext\\s+(?:${WEEKDAY_NAME})\\b`,
    "i",
  ),
  new RegExp(
    `\\bnext\\s+week(?:\\s+on)?\\s+(?:${WEEKDAY_NAME})\\b${WEEKDAY_TIME_REQUIRED}`,
    "i",
  ),
  new RegExp(`\\bnext\\s+(?:${WEEKDAY_NAME})\\b${WEEKDAY_TIME_REQUIRED}`, "i"),
  new RegExp(`\\b(?:this\\s+)?(?:${WEEKDAY_NAME})\\b${WEEKDAY_TIME_REQUIRED}`, "i"),
  new RegExp(`\\bnext\\s+week(?:\\s+on)?\\s+(?:${WEEKDAY_NAME})\\b`, "i"),
  new RegExp(`\\bnext\\s+(?:${WEEKDAY_NAME})\\b`, "i"),
  /\bin\s+(?:one|1|\d+)\s+weeks?\b/i,
  /\bin\s+\d+\s+days?\b/i,
  /\bnext\s+week\b/i,
  /\b(tomorrow|today|yesterday|demain|aujourd['’]?hui|hier)\b/i,
  new RegExp(`\\b(?:this\\s+)?(?:${WEEKDAY_NAME})\\b`, "i"),
];

function scheduleSnippetHasClockTime(snippet: string): boolean {
  return (
    /\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/i.test(snippet) ||
    /\b(?:at|à)\s+\d{1,2}h(\d{2})?\b/i.test(snippet) ||
    /\b\d{1,2}h(\d{2})?\b/i.test(snippet)
  );
}

function parseFrenchHourMinute(lower: string): {
  dayWord?: string;
  hour?: number;
  minute?: number;
} | null {
  const dayFrench = lower.match(
    /\b(today|tomorrow|yesterday|demain|aujourd'hui|hier)\b(?:\s+(?:at|à)\s+|\s+)?(\d{1,2})h(\d{2})?\b/,
  );
  if (dayFrench) {
    const dayMap: Record<string, string> = {
      demain: "tomorrow",
      "aujourd'hui": "today",
      hier: "yesterday",
    };
    const dayWord = dayMap[dayFrench[1]!] ?? dayFrench[1]!;
    return {
      dayWord,
      hour: Number.parseInt(dayFrench[2]!, 10),
      minute: Number.parseInt(dayFrench[3] ?? "0", 10),
    };
  }

  const trailingFrench = lower.match(/\b(?:at|à)\s+(\d{1,2})h(\d{2})?\b/);
  if (trailingFrench) {
    const dayOnly = lower.match(/\b(today|tomorrow|yesterday|demain|aujourd'hui|hier)\b/);
    const dayMap: Record<string, string> = {
      demain: "tomorrow",
      "aujourd'hui": "today",
      hier: "yesterday",
    };
    return {
      dayWord: dayOnly ? (dayMap[dayOnly[1]!] ?? dayOnly[1]!) : undefined,
      hour: Number.parseInt(trailingFrench[1]!, 10),
      minute: Number.parseInt(trailingFrench[2] ?? "0", 10),
    };
  }

  return null;
}

/** Best-effort extract of scheduling phrases from a user message. */
export function extractScheduleDateTimeFromText(
  text: string,
  reference: Date = new Date(),
  timeZone?: string,
): string | null {
  const lower = text.trim().toLowerCase();
  const french = parseFrenchHourMinute(lower);
  if (french?.hour != null) {
    const dayWord = french.dayWord ?? "today";
    const isoDate = resolveRelativeDatePhrase(dayWord, reference, timeZone);
    if (isoDate) {
      return combineDateAndTime(isoDate, french.hour, french.minute ?? 0, timeZone);
    }
  }

  let bestResolved: string | null = null;
  let bestScore = -1;

  for (const pattern of SCHEDULE_SNIPPET_PATTERNS) {
    const flags = pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`;
    const re = new RegExp(pattern.source, flags);
    for (const match of text.matchAll(re)) {
      const snippet = match[0];
      const resolved = resolveRelativeDateTimePhrase(snippet, reference, timeZone);
      if (!resolved) {
        continue;
      }
      const score =
        snippet.length + (scheduleSnippetHasClockTime(snippet) ? 10_000 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestResolved = resolved;
      }
    }
  }

  return bestResolved;
}

/**
 * Events scheduling: prefer datetimes parsed from the user's message (deterministic).
 * Models often emit valid-looking ISO with the wrong month/year or hour; when the message
 * contains a phrase like "next friday 1 PM", that parse wins over create_record fields.
 */
export function applyEventScheduleFromUserMessage(
  values: Record<string, string>,
  userMessage: string | undefined,
  reference: Date = new Date(),
  timeZone?: string,
): Record<string, string> {
  const trimmed = userMessage?.trim();
  const durationMs = resolveEventDurationMsFromText(trimmed);
  const next: Record<string, string> = { ...values };

  if (trimmed) {
    // Model-provided end times are unreliable — always recompute from start + duration.
    delete next[EVENT_END_DATETIME_FIELD];

    const schedule = extractScheduleDateTimeFromText(trimmed, reference, timeZone);
    if (schedule) {
      next[EVENT_START_DATETIME_FIELD] = schedule;
    }
  }

  const startRaw = next[EVENT_START_DATETIME_FIELD]?.trim();
  if (startRaw && isValidLocalDateTimeString(startRaw)) {
    next[EVENT_START_DATETIME_FIELD] = normalizeDateTimeFieldValue(startRaw, reference, timeZone);
  }

  return applyEventDateTimeDefaults(next, reference, timeZone, durationMs);
}
