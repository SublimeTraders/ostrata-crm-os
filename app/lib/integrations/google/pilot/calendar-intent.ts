import {
  isMeetingRescheduleIntent,
  normalizeCalendarIntentText,
} from "@/lib/operations/resolve-calendar-reschedule";
import { isThreadMeetingReferenceIntent } from "@/lib/operations/resolve-thread-event-context";

function normalize(text: string): string {
  return normalizeCalendarIntentText(text);
}

const CALENDAR_NOUNS =
  /\b(calendar|meeting|meetings|appointment|appointments|event|events|call|calls|schedule)\b/;

const BATCH_OR_TIME =
  /\b(all|every|entire|whole|tomorrow|today|yesterday|this week|next week|this month|next month|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/;

const CLEAR_CANCEL =
  /\b(clear|cancel|cancelled|canceled|remove|delete|drop|free up|block off|wipe|empty)\b/;

const UNAVAILABLE =
  /\b(unavailable|not available|won't be available|wont be available|out of office|ooo|sick|day off|can't make it|cant make it)\b/;

const RESCHEDULE =
  /\b(move|reschedule|shift|push|postpone|delay|bump)\b/;

/** Batch calendar changes — route to full Pilot agent (Google Calendar tools), not CRM CRUD fast path. */
export function isGoogleCalendarScheduleMutationIntent(text: string): boolean {
  const n = normalize(text);
  if (!n) {
    return false;
  }

  const calendarish =
    CALENDAR_NOUNS.test(n) || /\bmy day\b/.test(n) || /\bmy schedule\b/.test(n);

  if (!calendarish) {
    return false;
  }

  if (CLEAR_CANCEL.test(n) && (BATCH_OR_TIME.test(n) || /\b(my|the)\s+(calendar|schedule|day)\b/.test(n))) {
    return true;
  }

  if (
    CLEAR_CANCEL.test(n) &&
    (/\b(?:this|that|the)\s+(?:meeting|event|call|appointment)\b/.test(n) ||
      isThreadMeetingReferenceIntent(text))
  ) {
    return true;
  }

  if (UNAVAILABLE.test(n)) {
    return true;
  }

  if (RESCHEDULE.test(n) && BATCH_OR_TIME.test(n)) {
    return true;
  }

  return false;
}

/** User expects Google Calendar times changed, not CRM-only update_record. */
export function isGoogleCalendarModifyIntent(text: string): boolean {
  return isMeetingRescheduleIntent(text);
}

/** User expects Google Calendar events removed, not CRM-only delete_record. */
export function isGoogleCalendarClearIntent(text: string): boolean {
  const n = normalize(text);
  if (!n) {
    return false;
  }

  if (!isGoogleCalendarScheduleMutationIntent(text)) {
    return false;
  }

  return CLEAR_CANCEL.test(n) || UNAVAILABLE.test(n);
}
