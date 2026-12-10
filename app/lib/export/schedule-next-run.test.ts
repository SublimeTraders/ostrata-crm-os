import { describe, expect, it } from "vitest";

import { computeNextExportRunAt } from "@/lib/export/schedule-next-run";

describe("computeNextExportRunAt", () => {
  it("returns a weekly run in the future", () => {
    const after = new Date("2026-07-06T10:00:00.000Z");
    const next = computeNextExportRunAt({
      frequency: "weekly",
      dayOfWeek: 1,
      dayOfMonth: 1,
      preferredHour: 3,
      timezone: "UTC",
      startDate: "2026-07-01",
      endDate: "2026-12-31",
      after,
    });

    expect(next).not.toBeNull();
    expect(next!.getTime()).toBeGreaterThan(after.getTime());
  });

  it("returns null when past end date", () => {
    const next = computeNextExportRunAt({
      frequency: "weekly",
      dayOfWeek: 1,
      dayOfMonth: 1,
      preferredHour: 3,
      timezone: "UTC",
      startDate: "2026-01-01",
      endDate: "2026-01-31",
      after: new Date("2026-07-06T10:00:00.000Z"),
    });

    expect(next).toBeNull();
  });

  it("schedules monthly runs", () => {
    const next = computeNextExportRunAt({
      frequency: "monthly",
      dayOfWeek: 1,
      dayOfMonth: 15,
      preferredHour: 9,
      timezone: "Europe/Paris",
      startDate: "2026-07-01",
      endDate: "2027-01-01",
      after: new Date("2026-07-06T08:00:00.000Z"),
    });

    expect(next).not.toBeNull();
  });
});
