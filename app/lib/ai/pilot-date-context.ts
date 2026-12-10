import { formatIsoDateLocal } from "@/lib/dates/format-iso-date";
import { formatIsoDateInZone, getZonedDateParts, weekdayIndexInZone } from "@/lib/dates/timezone";
import { resolveRelativeDatePhrase } from "@/lib/operations/resolve-relative-date";
import { resolveRelativeDateTimePhrase } from "@/lib/operations/resolve-relative-datetime";

const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

const WEEKDAY_RESOLVE_ORDER = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
] as const;

function formatLocalTime(date: Date, timeZone?: string): string {
  if (timeZone) {
    const parts = getZonedDateParts(date, timeZone);
    return `${pad2(parts.hour)}:${pad2(parts.minute)}`;
  }
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** Injected into Pilot system prompt — authoritative "today" for relative date math. */
export function buildPilotDateContext(now: Date = new Date(), timeZone?: string): string {
  const iso = timeZone ? formatIsoDateInZone(now, timeZone) : formatIsoDateLocal(now);
  const tomorrowIso =
    resolveRelativeDatePhrase("tomorrow", now, timeZone) ?? iso;
  const inOneWeekIso = resolveRelativeDatePhrase("in one week", now, timeZone) ?? iso;
  const nextWednesdayIso =
    resolveRelativeDatePhrase("next wednesday", now, timeZone) ?? tomorrowIso;
  const nextFridayIso = resolveRelativeDatePhrase("next friday", now, timeZone) ?? tomorrowIso;
  const nextWednesdayTen =
    resolveRelativeDateTimePhrase("next wednesday 10am", now, timeZone) ??
    `${nextWednesdayIso}T10:00:00`;
  const tomorrowTen =
    resolveRelativeDateTimePhrase("tomorrow 10am", now, timeZone) ?? `${tomorrowIso}T10:00:00`;
  const nextFridayOnePm =
    resolveRelativeDateTimePhrase("next friday 1 pm", now, timeZone) ??
    `${nextFridayIso}T13:00:00`;
  const weekdayIndex = timeZone ? weekdayIndexInZone(now, timeZone) : now.getDay();
  const weekday = WEEKDAYS[weekdayIndex] ?? "Unknown";
  const tz = timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const localTime = formatLocalTime(now, timeZone);
  const weekdayAnchors = WEEKDAY_RESOLVE_ORDER.map((day) => {
    const iso = resolveRelativeDatePhrase(day, now, timeZone);
    const nextIso = resolveRelativeDatePhrase(`next ${day}`, now, timeZone);
    if (!iso) {
      return null;
    }
    const label = day.charAt(0).toUpperCase() + day.slice(1);
    return nextIso && nextIso !== iso
      ? `- ${label} → ${iso} (plain "monday" = next occurrence); next ${label} → ${nextIso}`
      : `- ${label} → ${iso}`;
  })
    .filter(Boolean)
    .join("\n");

  return [
    "## TODAY (authoritative — use for every relative date)",
    `**Right now:** ${weekday}, **${iso}** at **${localTime}** (${tz}).`,
    "All weekday and relative phrases below are precomputed in the user's timezone — copy ISO dates into calendar tools (`target_date`, `start_date`) instead of guessing.",
    "For **Events**, still pass `start_datetime` / `end_datetime` using the anchors below when you can. If the user said a relative time (tomorrow, next Friday 1 PM, etc.), the **server recomputes from their exact words** on save — your values are a fallback when the message has no schedule phrase.",
    "",
    "**Weekday anchors:**",
    weekdayAnchors,
    "",
    "**Anchors (copy these — do not guess months/years):**",
    `- tomorrow → ${tomorrowIso}`,
    `- tomorrow 10:00 → ${tomorrowTen}`,
    `- in one week → ${inOneWeekIso}`,
    `- next Wednesday → ${nextWednesdayIso} (example 10:00 → ${nextWednesdayTen})`,
    `- next Friday 1:00 PM → ${nextFridayOnePm}`,
    "",
    "**Calendar reschedule** — `update_google_calendar_events`: source `time_range` (e.g. tomorrow) + `target_date` ISO from anchors above + optional `text_query` (person/company). Example: move tomorrow's meeting with Marc to Monday → time_range tomorrow, target_date Monday ISO, text_query Marc.",
    "",
    "**create_record** — date fields: **YYYY-MM-DD**. Call **resolve_datetime** with the user's phrase (tomorrow, demain, next Friday) and copy `date`. Never invent a year. The server also overwrites date fields from the user message. Events: **start_datetime** / **end_datetime** as above.",
    "",
    "**search_records** — custom date fields need **operator** + ISO anchor:",
    `- "close date in the past" → \`{ field: "close_date", operator: "lt", value: "${iso}" }\``,
    `- "close date in the future" → \`{ field: "close_date", operator: "gt", value: "${iso}" }\``,
    `- Week range → two ISO bounds you compute from today`,
    "- WRONG: prose like `in the future` without operator",
  ].join("\n");
}
