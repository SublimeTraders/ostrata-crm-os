import { wallTimeToInstant } from "@/lib/dates/timezone";
import type { ExportScheduleFrequency } from "@/lib/export/types";

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function dateOnlyString(date: Date): string {
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

function parseDateOnly(value: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) {
    return null;
  }
  return {
    year: Number.parseInt(match[1]!, 10),
    month: Number.parseInt(match[2]!, 10),
    day: Number.parseInt(match[3]!, 10),
  };
}

function addDaysUtc(parts: { year: number; month: number; day: number }, days: number) {
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days));
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  };
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function compareDateParts(
  a: { year: number; month: number; day: number },
  b: { year: number; month: number; day: number },
): number {
  if (a.year !== b.year) return a.year - b.year;
  if (a.month !== b.month) return a.month - b.month;
  return a.day - b.day;
}

function candidateWeeklyDate(
  from: { year: number; month: number; day: number },
  dayOfWeek: number,
): { year: number; month: number; day: number } {
  let cursor = { ...from };
  for (let i = 0; i < 14; i += 1) {
    const instant = wallTimeToInstant(
      `${cursor.year}-${pad2(cursor.month)}-${pad2(cursor.day)}T12:00:00`,
      "UTC",
    );
    if (instant && instant.getUTCDay() === dayOfWeek) {
      return cursor;
    }
    cursor = addDaysUtc(cursor, 1);
  }
  return from;
}

function candidateMonthlyDate(
  from: { year: number; month: number; day: number },
  dayOfMonth: number,
): { year: number; month: number; day: number } {
  let year = from.year;
  let month = from.month;
  if (from.day > dayOfMonth) {
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  const day = Math.min(dayOfMonth, daysInMonth(year, month));
  return { year, month, day };
}

export function computeNextExportRunAt(input: {
  frequency: ExportScheduleFrequency;
  dayOfWeek: number;
  dayOfMonth: number;
  preferredHour: number;
  timezone: string;
  startDate: string;
  endDate: string;
  after?: Date;
}): Date | null {
  const startParts = parseDateOnly(input.startDate);
  const endParts = parseDateOnly(input.endDate);
  if (!startParts || !endParts) {
    return null;
  }

  const after = input.after ?? new Date();
  const afterParts = {
    year: after.getUTCFullYear(),
    month: after.getUTCMonth() + 1,
    day: after.getUTCDate(),
  };

  let fromParts =
    compareDateParts(afterParts, startParts) < 0 ? startParts : afterParts;

  if (input.frequency === "weekly") {
    fromParts = candidateWeeklyDate(fromParts, input.dayOfWeek);
  } else {
    fromParts = candidateMonthlyDate(fromParts, input.dayOfMonth);
  }

  if (compareDateParts(fromParts, endParts) > 0) {
    return null;
  }

  const wallTime = `${fromParts.year}-${pad2(fromParts.month)}-${pad2(fromParts.day)}T${pad2(input.preferredHour)}:00:00`;
  const instant = wallTimeToInstant(wallTime, input.timezone, input.preferredHour);
  if (!instant) {
    return null;
  }

  if (instant <= after) {
    const nextFrom =
      input.frequency === "weekly"
        ? addDaysUtc(fromParts, 7)
        : candidateMonthlyDate(addDaysUtc(fromParts, 1), input.dayOfMonth);
    return computeNextExportRunAt({
      ...input,
      after: new Date(after.getTime() + 60_000),
      startDate: `${nextFrom.year}-${pad2(nextFrom.month)}-${pad2(nextFrom.day)}`,
    });
  }

  const endInstant = wallTimeToInstant(
    `${endParts.year}-${pad2(endParts.month)}-${pad2(endParts.day)}T23:59:59`,
    input.timezone,
    23,
  );
  if (!endInstant || instant > endInstant) {
    return null;
  }

  return instant;
}

export function formatScheduleDateInput(date: Date): string {
  return dateOnlyString(date);
}
