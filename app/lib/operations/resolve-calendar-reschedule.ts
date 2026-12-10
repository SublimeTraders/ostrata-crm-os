import { resolveRelativeDatePhrase } from "@/lib/operations/resolve-relative-date";
import {
  extractScheduleDateTimeFromText,
  resolveRelativeDateTimePhrase,
} from "@/lib/operations/resolve-relative-datetime";
import type { ThreadEventTarget } from "@/lib/operations/resolve-thread-event-context";
import { isThreadMeetingReferenceIntent } from "@/lib/operations/resolve-thread-event-context";

export type CalendarTimeRange =
  | "today"
  | "tomorrow"
  | "this_week"
  | "next_week"
  | "this_month";

const WEEKDAY_TOKEN =
  "sunday|sun|monday|mon|tuesday|tue|tues|wednesday|wed|thursday|thu|thur|thurs|friday|fri|saturday|sat";

const RESCHEDULE_RE =
  /\b(move|reschedule|shift|push|postpone|delay|bump)\b/;

const MEETING_RE =
  /\b(calendar|meeting|meetings|appointment|appointments|event|events|call|calls|schedule)\b/;

export function normalizeCalendarIntentText(text: string): string {
  return text
    .trim()
    .replace(/[.!?]+$/g, "")
    .replace(/'s\b/gi, "")
    .replace(/'/g, " ")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export function isMeetingRescheduleIntent(text: string): boolean {
  const n = normalizeCalendarIntentText(text);
  return RESCHEDULE_RE.test(n) && MEETING_RE.test(n);
}

export type ParsedMeetingRescheduleRequest = {
  timeRange?: CalendarTimeRange;
  startDate?: string;
  endDate?: string;
  targetDate?: string;
  targetDatePhrase?: string;
  targetStartWall?: string;
  offsetMinutes?: number;
  textQuery?: string;
  eventIds?: string[];
};

function parseWeekdayTargetPhrase(normalized: string): string | null {
  const toMatch = normalized.match(
    new RegExp(
      `\\bto\\s+(?:(next)\\s+)?(${WEEKDAY_TOKEN})(?:\\s+same\\s+time|\\s+\\d{1,2}(?::\\d{2})?\\s*(?:am|pm)?)?\\b`,
      "i",
    ),
  );
  if (toMatch?.[2]) {
    const weekday = toMatch[2]!.toLowerCase();
    return toMatch[1] ? `next ${weekday}` : weekday;
  }

  const onMatch = normalized.match(
    new RegExp(`\\bon\\s+(?:(next)\\s+)?(${WEEKDAY_TOKEN})\\b`, "i"),
  );
  if (onMatch?.[2]) {
    const weekday = onMatch[2]!.toLowerCase();
    return onMatch[1] ? `next ${weekday}` : weekday;
  }

  return null;
}

function parseTargetStartWall(
  userText: string,
  normalized: string,
  now: Date,
  timeZone: string,
): string | undefined {
  const schedule = extractScheduleDateTimeFromText(userText, now, timeZone);
  if (schedule) {
    return schedule;
  }

  const targetPhrase = parseWeekdayTargetPhrase(normalized);
  if (!targetPhrase) {
    return undefined;
  }

  const withTime = normalized.match(
    new RegExp(
      `\\bto\\s+(?:(?:next)\\s+)?(?:${WEEKDAY_TOKEN})\\s+(\\d{1,2}(?::\\d{2})?\\s*(?:am|pm))\\b`,
      "i",
    ),
  );
  if (withTime?.[1]) {
    const resolved = resolveRelativeDateTimePhrase(
      `${targetPhrase} ${withTime[1]}`,
      now,
      timeZone,
    );
    if (resolved) {
      return resolved;
    }
  }

  const dateOnly = resolveRelativeDatePhrase(targetPhrase, now, timeZone);
  return dateOnly ? `${dateOnly}T09:00:00` : undefined;
}

function parseSourceWindow(
  normalized: string,
  now: Date,
  timeZone: string,
): Pick<ParsedMeetingRescheduleRequest, "timeRange" | "startDate"> {
  if (/\btomorrows?\b/.test(normalized)) {
    return { timeRange: "tomorrow" };
  }
  if (/\btodays?\b/.test(normalized)) {
    return { timeRange: "today" };
  }
  if (/\bthis week\b/.test(normalized)) {
    return { timeRange: "this_week" };
  }
  if (/\bnext week\b/.test(normalized)) {
    return { timeRange: "next_week" };
  }

  const onDay = normalized.match(
    new RegExp(`\\bon\\s+(?:(next)\\s+)?(${WEEKDAY_TOKEN})\\b`, "i"),
  );
  if (onDay?.[2]) {
    const phrase = onDay[1] ? `next ${onDay[2]!.toLowerCase()}` : onDay[2]!.toLowerCase();
    const iso = resolveRelativeDatePhrase(phrase, now, timeZone);
    if (iso) {
      return { startDate: iso };
    }
  }

  const sourceDay = normalized.match(
    new RegExp(`\\b(?:on\\s+)?(${WEEKDAY_TOKEN})'?s?\\s+(?:meeting|call|appointment|event)\\b`, "i"),
  );
  if (sourceDay?.[1]) {
    const iso = resolveRelativeDatePhrase(sourceDay[1]!.toLowerCase(), now, timeZone);
    if (iso) {
      return { startDate: iso };
    }
  }

  return {};
}

function parseTextQuery(normalized: string): string | undefined {
  const withTo = normalized.match(/\bwith\s+(.+?)\s+to\s+/i);
  if (withTo?.[1]) {
    return withTo[1]
      .replace(/\bfrom\b/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  const withMeeting = normalized.match(
    /\b(?:meeting|call|appointment|event)\s+with\s+(.+?)(?:\s+to\s+|\s+on\s+|\s+from\s+|$)/i,
  );
  if (withMeeting?.[1]) {
    return withMeeting[1]
      .replace(/\bfrom\b/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  return undefined;
}

function parseOffsetMinutes(normalized: string): number | undefined {
  const later = normalized.match(/\b(\d+)\s*(?:min(?:ute)?s?|hours?)\s+(?:later|after)\b/i);
  if (later?.[1]) {
    const amount = Number.parseInt(later[1]!, 10);
    if (/\bhours?\b/i.test(later[0] ?? "")) {
      return amount * 60;
    }
    return amount;
  }

  const earlier = normalized.match(/\b(\d+)\s*(?:min(?:ute)?s?|hours?)\s+(?:earlier|sooner)\b/i);
  if (earlier?.[1]) {
    const amount = Number.parseInt(earlier[1]!, 10);
    const minutes = /\bhours?\b/i.test(earlier[0] ?? "") ? amount * 60 : amount;
    return -minutes;
  }

  const signed = normalized.match(/\b([+-]?\d+)\s*(?:min(?:ute)?s?)\b/i);
  if (signed?.[1]) {
    return Number.parseInt(signed[1]!, 10);
  }

  return undefined;
}

/** Parse "move tomorrow's meeting with Marc to Monday" into calendar tool args. */
export function parseMeetingRescheduleRequest(
  userText: string,
  now: Date,
  timeZone: string,
  threadTarget?: ThreadEventTarget | null,
): ParsedMeetingRescheduleRequest | null {
  const normalized = normalizeCalendarIntentText(userText);
  if (!isMeetingRescheduleIntent(userText) && !isThreadMeetingReferenceIntent(userText)) {
    return null;
  }

  let source = parseSourceWindow(normalized, now, timeZone);
  if (!source.timeRange && !source.startDate && threadTarget?.sourceDateIso) {
    source = { startDate: threadTarget.sourceDateIso };
  }

  const targetDatePhrase = parseWeekdayTargetPhrase(normalized);
  const offsetMinutes = parseOffsetMinutes(normalized);
  const textQuery = parseTextQuery(normalized);
  const targetStartWall = parseTargetStartWall(userText, normalized, now, timeZone);

  let targetDate: string | undefined;
  if (targetStartWall) {
    targetDate = targetStartWall.slice(0, 10);
  } else if (targetDatePhrase) {
    targetDate = resolveRelativeDatePhrase(targetDatePhrase, now, timeZone) ?? undefined;
  }

  const eventIds =
    threadTarget?.googleCalendarEventId?.trim()
      ? [threadTarget.googleCalendarEventId.trim()]
      : undefined;

  if (!source.timeRange && !source.startDate && !eventIds?.length) {
    return null;
  }

  if (!targetDate && !targetStartWall && offsetMinutes == null) {
    return null;
  }

  return {
    ...source,
    targetDate,
    targetDatePhrase: targetDatePhrase ?? undefined,
    targetStartWall,
    offsetMinutes,
    textQuery,
    eventIds,
  };
}

export function resolveTargetDateInput(input: {
  targetDate?: string;
  targetDatePhrase?: string;
  userMessage?: string;
  now?: Date;
  timeZone: string;
}): string | undefined {
  const direct = input.targetDate?.trim();
  if (direct && /^\d{4}-\d{2}-\d{2}$/.test(direct)) {
    return direct;
  }

  const phrase = input.targetDatePhrase?.trim();
  if (phrase) {
    const resolved = resolveRelativeDatePhrase(phrase, input.now ?? new Date(), input.timeZone);
    if (resolved) {
      return resolved;
    }
  }

  const message = input.userMessage?.trim();
  if (!message) {
    return undefined;
  }

  const parsed = parseMeetingRescheduleRequest(message, input.now ?? new Date(), input.timeZone);
  return parsed?.targetDate;
}

export type ParsedMeetingClearRequest = {
  timeRange?: CalendarTimeRange;
  startDate?: string;
  endDate?: string;
  textQuery?: string;
  eventIds?: string[];
};

/** Parse "cancel all meetings on monday" → calendar delete window. */
export function parseMeetingClearRequest(
  userText: string,
  now: Date,
  timeZone: string,
  threadTarget?: ThreadEventTarget | null,
): ParsedMeetingClearRequest | null {
  const normalized = normalizeCalendarIntentText(userText);
  const isClear =
    /\b(clear|cancel|cancelled|canceled|remove|delete|drop|free up|block off|wipe|empty)\b/.test(
      normalized,
    ) && /\b(calendar|meeting|meetings|appointment|appointments|event|events|call|calls|schedule)\b/.test(
      normalized,
    );

  if (!isClear && !isThreadMeetingReferenceIntent(userText)) {
    return null;
  }

  const source = parseSourceWindow(normalized, now, timeZone);
  const eventIds =
    threadTarget?.googleCalendarEventId?.trim()
      ? [threadTarget.googleCalendarEventId.trim()]
      : undefined;

  if (!source.timeRange && !source.startDate && !eventIds?.length) {
    if (threadTarget?.sourceDateIso) {
      return {
        startDate: threadTarget.sourceDateIso,
        endDate: threadTarget.sourceDateIso,
        eventIds,
      };
    }
    return null;
  }

  return {
    timeRange: source.timeRange,
    startDate: source.startDate,
    endDate: source.startDate,
    eventIds,
  };
}
