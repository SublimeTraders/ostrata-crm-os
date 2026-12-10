import { describe, expect, it } from "vitest";

import {
  defaultReminderAtFromValues,
  reminderEnabledMissingAt,
  shouldDeferSetReminderPersist,
  valuesAfterSetReminderToggle,
} from "@/lib/operations/task-reminder-fields";
import {
  REMINDER_AT_FIELD_API_NAME,
  SET_REMINDER_FIELD_API_NAME,
} from "@/lib/workspace/users-schema";

describe("reminderEnabledMissingAt", () => {
  it("is true when reminder is on without a datetime", () => {
    expect(
      reminderEnabledMissingAt({ [SET_REMINDER_FIELD_API_NAME]: "true" }),
    ).toBe(true);
  });

  it("is false when reminder is on with a datetime", () => {
    expect(
      reminderEnabledMissingAt({
        [SET_REMINDER_FIELD_API_NAME]: "true",
        [REMINDER_AT_FIELD_API_NAME]: "2026-09-20T09:00",
      }),
    ).toBe(false);
  });

  it("is false when reminder is off", () => {
    expect(
      reminderEnabledMissingAt({ [SET_REMINDER_FIELD_API_NAME]: "false" }),
    ).toBe(false);
  });
});

describe("defaultReminderAtFromValues", () => {
  const now = new Date("2026-09-14T12:30:00");

  it("uses a future due date", () => {
    expect(
      defaultReminderAtFromValues({ due_date: "2026-09-20T10:00" }, now),
    ).toBe("2026-09-20T10:00");
  });

  it("uses now when the due date is in the past", () => {
    expect(
      defaultReminderAtFromValues({ due_date: "2026-08-18T10:00" }, now),
    ).toBe("2026-09-14T12:30");
  });

  it("uses now when there is no due date", () => {
    expect(defaultReminderAtFromValues({}, now)).toBe("2026-09-14T12:30");
  });
});

describe("valuesAfterSetReminderToggle", () => {
  const now = new Date("2026-09-14T12:30:00");

  it("fills reminder_at when enabling without a datetime", () => {
    expect(
      valuesAfterSetReminderToggle(
        { title: "Follow up", due_date: "2026-09-20T09:00" },
        true,
        now,
      ),
    ).toEqual({
      title: "Follow up",
      due_date: "2026-09-20T09:00",
      [SET_REMINDER_FIELD_API_NAME]: "true",
      [REMINDER_AT_FIELD_API_NAME]: "2026-09-20T09:00",
    });
  });

  it("keeps an existing reminder_at when enabling", () => {
    expect(
      valuesAfterSetReminderToggle(
        {
          [REMINDER_AT_FIELD_API_NAME]: "2026-09-22T08:00",
        },
        true,
        now,
      )[REMINDER_AT_FIELD_API_NAME],
    ).toBe("2026-09-22T08:00");
  });

  it("does not clear reminder_at when disabling", () => {
    expect(
      valuesAfterSetReminderToggle(
        {
          [SET_REMINDER_FIELD_API_NAME]: "true",
          [REMINDER_AT_FIELD_API_NAME]: "2026-09-22T08:00",
        },
        false,
        now,
      ),
    ).toMatchObject({
      [SET_REMINDER_FIELD_API_NAME]: "false",
      [REMINDER_AT_FIELD_API_NAME]: "2026-09-22T08:00",
    });
  });
});

describe("shouldDeferSetReminderPersist", () => {
  it("defers when enabling reminder with no previous datetime", () => {
    const snapshot = JSON.stringify({
      [SET_REMINDER_FIELD_API_NAME]: "false",
    });
    expect(
      shouldDeferSetReminderPersist(
        SET_REMINDER_FIELD_API_NAME,
        {
          [SET_REMINDER_FIELD_API_NAME]: "true",
          [REMINDER_AT_FIELD_API_NAME]: "2026-09-14T12:30",
        },
        snapshot,
      ),
    ).toBe(true);
  });

  it("persists immediately when re-enabling with an existing datetime", () => {
    const snapshot = JSON.stringify({
      [SET_REMINDER_FIELD_API_NAME]: "false",
      [REMINDER_AT_FIELD_API_NAME]: "2026-09-20T09:00",
    });
    expect(
      shouldDeferSetReminderPersist(
        SET_REMINDER_FIELD_API_NAME,
        {
          [SET_REMINDER_FIELD_API_NAME]: "true",
          [REMINDER_AT_FIELD_API_NAME]: "2026-09-20T09:00",
        },
        snapshot,
      ),
    ).toBe(false);
  });

  it("does not defer when turning reminder off", () => {
    expect(
      shouldDeferSetReminderPersist(
        SET_REMINDER_FIELD_API_NAME,
        { [SET_REMINDER_FIELD_API_NAME]: "false" },
        JSON.stringify({ [SET_REMINDER_FIELD_API_NAME]: "true" }),
      ),
    ).toBe(false);
  });

  it("does not defer edits to other fields", () => {
    expect(
      shouldDeferSetReminderPersist(
        "title",
        { [SET_REMINDER_FIELD_API_NAME]: "true" },
        JSON.stringify({ title: "Old" }),
      ),
    ).toBe(false);
  });
});
