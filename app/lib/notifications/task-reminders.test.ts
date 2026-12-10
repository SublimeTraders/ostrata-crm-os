import { describe, expect, it } from "vitest";

import { getTaskReminderNotificationCopy } from "@/lib/notifications/task-reminder-notification-copy";
import { __testOnly } from "@/lib/notifications/task-reminders";

describe("task-reminders helpers", () => {
  it("treats yes/true/1 as reminder enabled", () => {
    expect(__testOnly.isCheckboxTrue("true")).toBe(true);
    expect(__testOnly.isCheckboxTrue("yes")).toBe(true);
    expect(__testOnly.isCheckboxTrue(true)).toBe(true);
    expect(__testOnly.isCheckboxTrue("false")).toBe(false);
  });

  it("interprets datetime-local reminder as wall time in member timezone", () => {
    const due = __testOnly.reminderInstant("2026-09-08T17:42:00", "Europe/Paris");
    expect(due).not.toBeNull();
    // Paris is UTC+2 in September → 15:42Z
    expect(due!.toISOString()).toBe("2026-09-08T15:42:00.000Z");
  });

  it("allows a new notification after reminder_at is rescheduled past reminder_sent_at", () => {
    expect(
      __testOnly.alreadyNotifiedForReminder(
        "2026-09-09T09:10:00",
        "2026-09-08T17:44:53.000Z",
        "Europe/Paris",
      ),
    ).toBe(false);
  });

  it("skips when reminder_sent_at is at or after the due instant", () => {
    expect(
      __testOnly.alreadyNotifiedForReminder(
        "2026-09-09T09:10:00",
        "2026-09-09T07:11:00.000Z",
        "Europe/Paris",
      ),
    ).toBe(true);
  });
});

describe("task reminder notification copy", () => {
  it("returns English and French title/body", () => {
    const en = getTaskReminderNotificationCopy("en");
    expect(en.title).toBe("Task reminder");
    expect(en.body("test notification")).toContain("test notification");

    const fr = getTaskReminderNotificationCopy("fr");
    expect(fr.title).toBe("Rappel de tâche");
    expect(fr.body("test notification")).toContain("test notification");
    expect(fr.body("test notification").toLowerCase()).toContain("rappel");
  });
});

describe("buildTaskReminderHref", () => {
  it("builds an Operations deep link", async () => {
    const { buildTaskReminderHref } = await import("@/lib/notifications/task-reminders");
    expect(buildTaskReminderHref("schema-1", "record-1")).toBe(
      "/dashboard/operations?schemaId=schema-1&recordId=record-1",
    );
  });
});
