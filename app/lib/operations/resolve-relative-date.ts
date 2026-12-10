import { formatIsoDateLocal as formatIsoDate } from "@/lib/dates/format-iso-date";
import {
  addDaysToIsoDate,
  formatIsoDateInZone,
  getZonedDateParts,
  weekdayIndexInZone,
} from "@/lib/dates/timezone";
import {
  applyEventDateTimeDefaults,
  normalizeDateTimeFieldValue,
  resolveRelativeDateTimePhrase,
} from "@/lib/operations/resolve-relative-datetime";
import { EVENT_START_DATETIME_FIELD } from "@/lib/workspace/events-schema";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const FR_WEEKDAY_TO_EN: Record<string, string> = {
  lundi: "monday",
  mardi: "tuesday",
  mercredi: "wednesday",
  jeudi: "thursday",
  vendredi: "friday",
  samedi: "saturday",
  dimanche: "sunday",
};

const WEEKDAY_CAPTURE =
  "sunday|sun|monday|mon|tuesday|tue|tues|wednesday|wed|thursday|thu|thur|thurs|friday|fri|saturday|sat";

const PREFERRED_DATE_FIELDS = [
  "due_date",
  "close_date",
  "deadline",
  "start_date",
  "end_date",
];

const WEEKDAY_LABELS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

/** Accent-fold + strip apostrophes so aujourd'hui / demain match. */
export function foldDatePhrase(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/['’`]/g, "")
    .toLowerCase();
}

/** Map French relative-date wording onto the English phrases this module already parses. */
export function toEnglishDatePhrase(folded: string): string {
  let next = folded.replace(/\s+/g, " ").trim();
  next = next.replace(/\baujourdhui\b/g, "today");
  next = next.replace(/\bapres[- ]?demain\b/g, "in 2 days");
  next = next.replace(/\bdemain\b/g, "tomorrow");
  next = next.replace(/\bhier\b/g, "yesterday");
  next = next.replace(/\b(?:la\s+)?semaine\s+prochaine\b/g, "in one week");
  next = next.replace(/\b(?:la\s+)?semaine\s+derniere\b/g, "last week");
  next = next.replace(/\bdans\s+(\d+)\s+jours?\b/g, "in $1 days");
  next = next.replace(/\bdans\s+(\d+)\s+semaines?\b/g, "in $1 weeks");
  next = next.replace(
    /\b(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\s+prochain(?:e)?\b/g,
    (_, day: string) => `next ${FR_WEEKDAY_TO_EN[day] ?? day}`,
  );
  next = next.replace(
    /\bprochain(?:e)?\s+(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\b/g,
    (_, day: string) => `next ${FR_WEEKDAY_TO_EN[day] ?? day}`,
  );
  for (const [fr, en] of Object.entries(FR_WEEKDAY_TO_EN)) {
    next = next.replace(new RegExp(`\\b${fr}\\b`, "g"), en);
  }
  return next;
}

const WEEKDAY_INDEX: Record<string, number> = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  tues: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  thur: 4,
  thurs: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
};

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function mondayOnOrBefore(date: Date): Date {
  const day = date.getDay();
  const diffToMonday = (day + 6) % 7;
  return addDays(date, -diffToMonday);
}

function resolveWeekday(
  weekday: number,
  reference: Date,
  mode: "next" | "next_calendar_week",
): Date {
  const today = startOfLocalDay(reference);

  if (mode === "next_calendar_week") {
    const mondayNextWeek = addDays(mondayOnOrBefore(today), 7);
    return addDays(mondayNextWeek, (weekday + 6) % 7);
  }

  let daysAhead = (weekday - today.getDay() + 7) % 7;
  if (daysAhead === 0) {
    daysAhead = 7;
  }
  return addDays(today, daysAhead);
}

function parseWeekdayToken(token: string): number | null {
  return WEEKDAY_INDEX[token.trim().toLowerCase()] ?? null;
}

function referenceIsoDate(reference: Date, timeZone?: string): string {
  if (!timeZone) {
    return formatIsoDate(startOfLocalDay(reference));
  }
  return formatIsoDateInZone(reference, timeZone);
}

function resolveWeekdayIso(
  weekday: number,
  reference: Date,
  mode: "next" | "next_calendar_week",
  timeZone?: string,
): string {
  if (!timeZone) {
    return formatIsoDate(resolveWeekday(weekday, reference, mode));
  }

  const todayIso = referenceIsoDate(reference, timeZone);
  const todayWeekday = weekdayIndexInZone(reference, timeZone);

  if (mode === "next_calendar_week") {
    const daysUntilMonday = (todayWeekday + 6) % 7;
    const thisMonday = addDaysToIsoDate(todayIso, -daysUntilMonday);
    const nextMonday = addDaysToIsoDate(thisMonday, 7);
    return addDaysToIsoDate(nextMonday, (weekday + 6) % 7);
  }

  let daysAhead = (weekday - todayWeekday + 7) % 7;
  if (daysAhead === 0) {
    daysAhead = 7;
  }
  return addDaysToIsoDate(todayIso, daysAhead);
}

/**
 * Best-effort parse of English/French relative date phrases → YYYY-MM-DD (local).
 * Returns the value unchanged when it is already ISO; null if empty or unrecognized.
 */
export function resolveRelativeDatePhrase(
  phrase: string,
  reference: Date = new Date(),
  timeZone?: string,
): string | null {
  const trimmed = phrase.trim();
  if (!trimmed) {
    return null;
  }
  if (ISO_DATE_RE.test(trimmed)) {
    return trimmed;
  }

  const folded = foldDatePhrase(
    trimmed.replace(/\s+/g, " ").replace(/^starting\s+/i, ""),
  );
  const english = toEnglishDatePhrase(folded);

  if (english === "today") {
    return referenceIsoDate(reference, timeZone);
  }

  if (english === "tomorrow") {
    return addDaysToIsoDate(referenceIsoDate(reference, timeZone), 1);
  }

  if (english === "yesterday") {
    return addDaysToIsoDate(referenceIsoDate(reference, timeZone), -1);
  }

  const inDays = english.match(/^in\s+(\d+)\s+days?$/);
  if (inDays) {
    return addDaysToIsoDate(referenceIsoDate(reference, timeZone), Number(inDays[1]));
  }

  if (english === "in one week" || english === "in 1 week") {
    return addDaysToIsoDate(referenceIsoDate(reference, timeZone), 7);
  }

  const inWeeks = english.match(/^in\s+(\d+)\s+weeks?$/);
  if (inWeeks) {
    return addDaysToIsoDate(referenceIsoDate(reference, timeZone), Number(inWeeks[1]) * 7);
  }

  const nextWeekDay = english.match(
    new RegExp(`^next\\s+week(?:\\s+on)?\\s+(${WEEKDAY_CAPTURE})$`),
  );
  if (nextWeekDay) {
    const weekday = parseWeekdayToken(nextWeekDay[1]!);
    if (weekday != null) {
      return resolveWeekdayIso(weekday, reference, "next_calendar_week", timeZone);
    }
  }

  const nextDay = english.match(new RegExp(`^next\\s+(${WEEKDAY_CAPTURE})$`));
  if (nextDay) {
    const weekday = parseWeekdayToken(nextDay[1]!);
    if (weekday != null) {
      return resolveWeekdayIso(weekday, reference, "next", timeZone);
    }
  }

  const thisDay = english.match(new RegExp(`^(?:this\\s+)?(${WEEKDAY_CAPTURE})$`));
  if (thisDay) {
    const weekday = parseWeekdayToken(thisDay[1]!);
    if (weekday != null) {
      if (!timeZone) {
        const today = startOfLocalDay(reference);
        const daysAhead = (weekday - today.getDay() + 7) % 7;
        return formatIsoDate(addDays(today, daysAhead));
      }
      const todayIso = referenceIsoDate(reference, timeZone);
      const todayWeekday = weekdayIndexInZone(reference, timeZone);
      const daysAhead = (weekday - todayWeekday + 7) % 7;
      return addDaysToIsoDate(todayIso, daysAhead);
    }
  }

  return null;
}

const DATE_SNIPPET_PATTERNS: RegExp[] = [
  new RegExp(`\\bnext\\s+week(?:\\s+on)?\\s+(?:${WEEKDAY_CAPTURE})\\b`, "i"),
  /\bin\s+\d+\s+weeks?\b/i,
  /\bin\s+one\s+week\b/i,
  /\bin\s+\d+\s+days?\b/i,
  new RegExp(`\\bnext\\s+(?:${WEEKDAY_CAPTURE})\\b`, "i"),
  /\b(?:today|tomorrow|yesterday)\b/i,
  new RegExp(`\\b(?:this\\s+)?(?:${WEEKDAY_CAPTURE})\\b`, "i"),
];

/**
 * Pull the first relative calendar date out of a full user sentence
 * (e.g. "cree une tache pour demain prio high" → tomorrow's ISO).
 */
export function extractRelativeDateFromText(
  text: string,
  reference: Date = new Date(),
  timeZone?: string,
): string | null {
  const trimmed = text.trim();
  if (!trimmed) {
    return null;
  }

  const english = toEnglishDatePhrase(foldDatePhrase(trimmed));
  let best: string | null = null;
  let bestLen = -1;

  for (const pattern of DATE_SNIPPET_PATTERNS) {
    const flags = pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`;
    const re = new RegExp(pattern.source, flags);
    for (const match of english.matchAll(re)) {
      const snippet = match[0]?.trim() ?? "";
      if (!snippet || snippet.length <= bestLen) {
        continue;
      }
      const resolved = resolveRelativeDatePhrase(snippet, reference, timeZone);
      if (resolved) {
        best = resolved;
        bestLen = snippet.length;
      }
    }
  }

  return best;
}

function pickDateFieldToApply(
  fields: { apiName: string; type: string }[],
  values: Record<string, string>,
  mode: "create" | "update",
): string | null {
  const dateApis = fields
    .filter((field) => field.type === "date" || field.type === "datetime")
    .map((field) => field.apiName);
  if (dateApis.length === 0) {
    return null;
  }

  const preferred =
    PREFERRED_DATE_FIELDS.find((apiName) => dateApis.includes(apiName)) ?? dateApis[0]!;

  if (mode === "create") {
    return preferred;
  }

  if (values[preferred]?.trim()) {
    return preferred;
  }

  const present = dateApis.filter((apiName) => values[apiName]?.trim());
  return present.length === 1 ? present[0]! : null;
}

/**
 * Overwrite date fields from a relative phrase in the user message.
 * Models often emit valid-looking ISO with the wrong year (e.g. 2023-10-06 for "demain").
 */
export function applyDateFieldsFromUserMessage(
  fields: { apiName: string; type: string }[],
  values: Record<string, string>,
  userMessage: string | undefined,
  reference: Date = new Date(),
  timeZone?: string,
  mode: "create" | "update" = "create",
): Record<string, string> {
  const extracted = extractRelativeDateFromText(userMessage ?? "", reference, timeZone);
  if (!extracted) {
    return { ...values };
  }

  const target = pickDateFieldToApply(fields, values, mode);
  if (!target) {
    return { ...values };
  }

  return { ...values, [target]: extracted };
}

export type ResolvedDatetimeSnapshot = {
  ok: true;
  timezone: string;
  today: string;
  weekday: string;
  now_time: string;
  phrase: string;
  date: string | null;
  datetime: string | null;
  matched: boolean;
  note: string;
};

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatNowTime(now: Date, timeZone: string): string {
  const parts = getZonedDateParts(now, timeZone);
  return `${pad2(parts.hour)}:${pad2(parts.minute)}`;
}

/**
 * Clock + calendar snapshot for the LLM. Never invents years — always derived
 * from `now` in `timezone`.
 */
export function resolveDatetimeSnapshot(input: {
  phrase?: string;
  timezone: string;
  now?: Date;
}): ResolvedDatetimeSnapshot {
  const now = input.now ?? new Date();
  const timezone = input.timezone;
  const today = referenceIsoDate(now, timezone);
  const weekdayIndex = weekdayIndexInZone(now, timezone);
  const weekday = WEEKDAY_LABELS[weekdayIndex] ?? "Unknown";
  const nowTime = formatNowTime(now, timezone);
  const rawPhrase = input.phrase?.trim() ?? "";
  const note =
    "Copy `date` (YYYY-MM-DD) into date fields and `datetime` into datetime fields. Never invent month or year.";

  if (!rawPhrase) {
    const datetime = resolveRelativeDateTimePhrase("today", now, timezone);
    return {
      ok: true,
      timezone,
      today,
      weekday,
      now_time: nowTime,
      phrase: "now",
      date: today,
      datetime: datetime ?? `${today}T${nowTime}:00`,
      matched: true,
      note,
    };
  }

  const datetime = resolveRelativeDateTimePhrase(rawPhrase, now, timezone);
  const date =
    extractRelativeDateFromText(rawPhrase, now, timezone) ??
    resolveRelativeDatePhrase(rawPhrase, now, timezone);

  return {
    ok: true,
    timezone,
    today,
    weekday,
    now_time: nowTime,
    phrase: rawPhrase,
    date,
    datetime,
    matched: date != null || datetime != null,
    note: date || datetime
      ? note
      : `Unrecognized phrase. Use today=${today}. Do not guess a calendar date.`,
  };
}

/** Inclusive calendar range for week-style phrases (local). */
export function resolveRelativeDateRangePhrase(
  phrase: string,
  reference: Date = new Date(),
  timeZone?: string,
): { from: string; to: string } | null {
  const lower = phrase.trim().toLowerCase().replace(/\s+/g, " ");
  const todayIso = referenceIsoDate(reference, timeZone);

  if (lower === "this week") {
    if (!timeZone) {
      const today = startOfLocalDay(reference);
      const monday = mondayOnOrBefore(today);
      const sunday = addDays(monday, 6);
      return { from: formatIsoDate(monday), to: formatIsoDate(sunday) };
    }
    const todayWeekday = weekdayIndexInZone(reference, timeZone);
    const daysUntilMonday = (todayWeekday + 6) % 7;
    const monday = addDaysToIsoDate(todayIso, -daysUntilMonday);
    const sunday = addDaysToIsoDate(monday, 6);
    return { from: monday, to: sunday };
  }

  if (lower === "next week") {
    if (!timeZone) {
      const today = startOfLocalDay(reference);
      const monday = addDays(mondayOnOrBefore(today), 7);
      const sunday = addDays(monday, 6);
      return { from: formatIsoDate(monday), to: formatIsoDate(sunday) };
    }
    const todayWeekday = weekdayIndexInZone(reference, timeZone);
    const daysUntilMonday = (todayWeekday + 6) % 7;
    const monday = addDaysToIsoDate(todayIso, -daysUntilMonday + 7);
    const sunday = addDaysToIsoDate(monday, 6);
    return { from: monday, to: sunday };
  }

  if (lower === "last week") {
    if (!timeZone) {
      const today = startOfLocalDay(reference);
      const monday = addDays(mondayOnOrBefore(today), -7);
      const sunday = addDays(monday, 6);
      return { from: formatIsoDate(monday), to: formatIsoDate(sunday) };
    }
    const todayWeekday = weekdayIndexInZone(reference, timeZone);
    const daysUntilMonday = (todayWeekday + 6) % 7;
    const monday = addDaysToIsoDate(todayIso, -daysUntilMonday - 7);
    const sunday = addDaysToIsoDate(monday, 6);
    return { from: monday, to: sunday };
  }

  return null;
}

/** Normalize date-typed field values before persisting a record. */
export function resolveDateFieldValuesForCreate(
  fields: { apiName: string; type: string }[],
  values: Record<string, string>,
  reference: Date = new Date(),
  timeZone?: string,
): Record<string, string> {
  let next = { ...values };

  for (const field of fields) {
    if (field.type === "datetime") {
      const raw = next[field.apiName]?.trim();
      if (!raw) {
        continue;
      }
      next[field.apiName] = normalizeDateTimeFieldValue(raw, reference, timeZone);
      continue;
    }

    if (field.type !== "date" && field.type !== "datetime") {
      continue;
    }

    // Datetime fields already handled above via normalizeDateTimeFieldValue.
    if (field.type === "datetime") {
      continue;
    }

    const raw = next[field.apiName]?.trim();
    if (!raw) {
      continue;
    }

    const resolved = resolveRelativeDatePhrase(raw, reference, timeZone);
    if (resolved) {
      next[field.apiName] = resolved;
    }
  }

  if (fields.some((field) => field.apiName === EVENT_START_DATETIME_FIELD)) {
    next = applyEventDateTimeDefaults(next, reference, timeZone);
  }

  return next;
}
