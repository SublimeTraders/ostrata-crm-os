import {
  formatDateTimeForDateTimeLocalInput,
  formatLocalDateTimeString,
} from "@/lib/operations/resolve-relative-datetime";
import { parseCheckboxValue } from "@/lib/workspace/checkbox-field";
import {
  REMINDER_AT_FIELD_API_NAME,
  SET_REMINDER_FIELD_API_NAME,
} from "@/lib/workspace/users-schema";

export const DUE_DATE_FIELD_API_NAME = "due_date" as const;
export function isSetReminderEnabled(
  values: Record<string, string | undefined>,
): boolean {
  return parseCheckboxValue(values[SET_REMINDER_FIELD_API_NAME]);
}

export function reminderEnabledMissingAt(
  values: Record<string, string | undefined>,
): boolean {
  return (
    isSetReminderEnabled(values) &&
    !values[REMINDER_AT_FIELD_API_NAME]?.trim()
  );
}

/** Default reminder datetime: future due date, otherwise now (datetime-local). */
export function defaultReminderAtFromValues(
  values: Record<string, string | undefined>,
  now: Date = new Date(),
): string {
  const nowLocal = formatDateTimeForDateTimeLocalInput(
    formatLocalDateTimeString(now),
  );
  const dueRaw = values[DUE_DATE_FIELD_API_NAME]?.trim() ?? "";
  if (!dueRaw) {
    return nowLocal;
  }
  const dueLocal = formatDateTimeForDateTimeLocalInput(dueRaw);
  if (!dueLocal) {
    return nowLocal;
  }
  return dueLocal >= nowLocal ? dueLocal : nowLocal;
}

export function valuesAfterSetReminderToggle(
  values: Record<string, string>,
  enabled: boolean,
  now: Date = new Date(),
): Record<string, string> {
  const next: Record<string, string> = {
    ...values,
    [SET_REMINDER_FIELD_API_NAME]: enabled ? "true" : "false",
  };
  if (enabled && !next[REMINDER_AT_FIELD_API_NAME]?.trim()) {
    next[REMINDER_AT_FIELD_API_NAME] = defaultReminderAtFromValues(next, now);
  }
  return next;
}

function parseEditSnapshot(
  editSnapshot: string | null,
): Record<string, string> | null {
  if (editSnapshot == null) {
    return null;
  }
  try {
    const parsed = JSON.parse(editSnapshot) as unknown;
    if (!parsed || typeof parsed !== "object") {
      return null;
    }
    return parsed as Record<string, string>;
  } catch {
    return null;
  }
}

/**
 * Enabling reminder on a task that has no datetime yet should not persist
 * immediately — the user needs to confirm Reminder at first.
 */
export function shouldDeferSetReminderPersist(
  fieldApiName: string | null,
  draft: Record<string, string>,
  editSnapshot: string | null,
): boolean {
  if (fieldApiName !== SET_REMINDER_FIELD_API_NAME) {
    return false;
  }
  if (!isSetReminderEnabled(draft)) {
    return false;
  }
  const previous = parseEditSnapshot(editSnapshot);
  if (previous?.[REMINDER_AT_FIELD_API_NAME]?.trim()) {
    return false;
  }
  return true;
}
