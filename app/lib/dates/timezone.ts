const ISO_DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const DATETIME_LOCAL_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export type ZonedDateParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

export function getZonedDateParts(instant: Date, timeZone: string): ZonedDateParts {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(instant);
  const read = (type: Intl.DateTimeFormatPartTypes): number => {
    const value = parts.find((part) => part.type === type)?.value ?? "0";
    return Number.parseInt(value, 10);
  };

  const hour = read("hour");
  return {
    year: read("year"),
    month: read("month"),
    day: read("day"),
    hour: hour === 24 ? 0 : hour,
    minute: read("minute"),
    second: read("second"),
  };
}

export function zonedPartsToWallTimeString(parts: ZonedDateParts): string {
  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}T${pad2(parts.hour)}:${pad2(parts.minute)}:${pad2(parts.second)}`;
}

export function instantToWallTimeString(instant: Date, timeZone: string): string {
  if (Number.isNaN(instant.getTime())) {
    return "";
  }
  return zonedPartsToWallTimeString(getZonedDateParts(instant, timeZone));
}

export function wallTimeToInstant(isoLocal: string, timeZone: string, fallbackHour = 9): Date | null {
  const trimmed = isoLocal.trim();
  if (!trimmed) {
    return null;
  }

  let year: number;
  let month: number;
  let day: number;
  let hour: number;
  let minute: number;
  let second: number;

  if (ISO_DATE_ONLY.test(trimmed)) {
    [year, month, day] = trimmed.split("-").map((part) => Number.parseInt(part, 10));
    hour = fallbackHour;
    minute = 0;
    second = 0;
  } else if (DATETIME_LOCAL_RE.test(trimmed)) {
    const [datePart, timePart] = trimmed.split("T");
    [year, month, day] = datePart.split("-").map((part) => Number.parseInt(part, 10));
    const timeSegments = timePart.split(":").map((part) => Number.parseInt(part, 10));
    hour = timeSegments[0] ?? 0;
    minute = timeSegments[1] ?? 0;
    second = timeSegments[2] ?? 0;
  } else {
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) {
      return null;
    }
    return parsed;
  }

  let utcGuess = Date.UTC(year, month - 1, day, hour, minute, second);
  const targetMs = utcGuess;

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const guess = new Date(utcGuess);
    const zoned = getZonedDateParts(guess, timeZone);
    const zonedMs = Date.UTC(
      zoned.year,
      zoned.month - 1,
      zoned.day,
      zoned.hour,
      zoned.minute,
      zoned.second,
    );
    const diffMs = targetMs - zonedMs;
    if (diffMs === 0) {
      return guess;
    }
    utcGuess += diffMs;
  }

  return new Date(utcGuess);
}

export function makeDateInTimeZone(
  timeZone: string,
  parts: Pick<ZonedDateParts, "year" | "month" | "day" | "hour" | "minute" | "second">,
): Date {
  const wall = zonedPartsToWallTimeString({
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: parts.hour,
    minute: parts.minute,
    second: parts.second,
  });
  return wallTimeToInstant(wall, timeZone) ?? new Date();
}

export function addDaysInTimeZone(instant: Date, days: number, timeZone: string): Date {
  const parts = getZonedDateParts(instant, timeZone);
  const base = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days, 12, 0, 0));
  const nextParts = getZonedDateParts(base, timeZone);
  return makeDateInTimeZone(timeZone, {
    year: nextParts.year,
    month: nextParts.month,
    day: nextParts.day,
    hour: parts.hour,
    minute: parts.minute,
    second: parts.second,
  });
}

export function nowInTimeZone(): Date {
  return new Date();
}

export function formatIsoDateInZone(instant: Date, timeZone: string): string {
  const parts = getZonedDateParts(instant, timeZone);
  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
}

export function addDaysToIsoDate(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map((part) => Number.parseInt(part, 10));
  const utc = new Date(Date.UTC(year, month - 1, day + days));
  return `${utc.getUTCFullYear()}-${pad2(utc.getUTCMonth() + 1)}-${pad2(utc.getUTCDate())}`;
}

const WEEKDAY_INDEX: Record<string, number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

/** Add a duration to a wall-time string, preserving the user's timezone semantics. */
export function addWallTimeDurationMs(
  startWall: string,
  durationMs: number,
  timeZone?: string,
): string {
  if (timeZone) {
    const startInstant = wallTimeToInstant(startWall, timeZone);
    if (!startInstant) {
      return "";
    }
    return instantToWallTimeString(new Date(startInstant.getTime() + durationMs), timeZone);
  }

  const trimmed = startWall.trim();
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!match) {
    return "";
  }

  const year = Number.parseInt(match[1]!, 10);
  const month = Number.parseInt(match[2]!, 10);
  const day = Number.parseInt(match[3]!, 10);
  const hour = Number.parseInt(match[4]!, 10);
  const minute = Number.parseInt(match[5]!, 10);
  const second = Number.parseInt(match[6] ?? "0", 10);
  const start = new Date(year, month - 1, day, hour, minute, second, 0);
  const end = new Date(start.getTime() + durationMs);
  return zonedPartsToWallTimeString({
    year: end.getFullYear(),
    month: end.getMonth() + 1,
    day: end.getDate(),
    hour: end.getHours(),
    minute: end.getMinutes(),
    second: end.getSeconds(),
  });
}

export function weekdayIndexInZone(instant: Date, timeZone: string): number {
  const weekday = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "long",
  })
    .format(instant)
    .toLowerCase();
  return WEEKDAY_INDEX[weekday] ?? 0;
}
