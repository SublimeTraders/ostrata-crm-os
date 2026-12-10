import type { AppLocale } from "@/i18n/config";
import en from "@/messages/en.json";
import fr from "@/messages/fr.json";

export const PILOT_RECORD_SAVE_ERROR_CODES = {
  duplicateContactEmail: "duplicate_contact_email",
  emailUniquenessCheckFailed: "email_uniqueness_check_failed",
  duplicateCompanySiren: "duplicate_company_siren",
  sirenUniquenessCheckFailed: "siren_uniqueness_check_failed",
  reminderAtRequired: "reminder_at_required",
} as const;

const LEGACY_DUPLICATE_CONTACT_EMAIL_MESSAGE =
  "A contact with this email address already exists in your workspace.";

const LEGACY_EMAIL_UNIQUENESS_MESSAGE = "Could not verify email uniqueness. Try again.";

const LEGACY_DUPLICATE_COMPANY_SIREN_MESSAGE =
  "A company with this SIREN already exists in your workspace.";

const LEGACY_SIREN_UNIQUENESS_MESSAGE = "Could not verify SIREN uniqueness. Try again.";

const LEGACY_REMINDER_AT_REQUIRED_MESSAGE =
  "Reminder at is required when Set reminder is enabled.";

type RecordCardErrorKey =
  | "duplicateContactEmail"
  | "emailUniquenessCheckFailed"
  | "duplicateCompanySiren"
  | "sirenUniquenessCheckFailed"
  | "reminderAtRequired";

function pilotRecordSaveErrorKey(error: string): RecordCardErrorKey | null {
  if (
    error === PILOT_RECORD_SAVE_ERROR_CODES.duplicateContactEmail ||
    error === LEGACY_DUPLICATE_CONTACT_EMAIL_MESSAGE
  ) {
    return "duplicateContactEmail";
  }
  if (
    error === PILOT_RECORD_SAVE_ERROR_CODES.emailUniquenessCheckFailed ||
    error === LEGACY_EMAIL_UNIQUENESS_MESSAGE
  ) {
    return "emailUniquenessCheckFailed";
  }
  if (
    error === PILOT_RECORD_SAVE_ERROR_CODES.duplicateCompanySiren ||
    error === LEGACY_DUPLICATE_COMPANY_SIREN_MESSAGE
  ) {
    return "duplicateCompanySiren";
  }
  if (
    error === PILOT_RECORD_SAVE_ERROR_CODES.sirenUniquenessCheckFailed ||
    error === LEGACY_SIREN_UNIQUENESS_MESSAGE
  ) {
    return "sirenUniquenessCheckFailed";
  }
  if (
    error === PILOT_RECORD_SAVE_ERROR_CODES.reminderAtRequired ||
    error === LEGACY_REMINDER_AT_REQUIRED_MESSAGE ||
    error === fr.operations.recordCard.reminderAtRequired
  ) {
    return "reminderAtRequired";
  }
  return null;
}

/** Localize known pilot record save errors (server actions, Pilot chat, etc.). */
export function formatPilotRecordSaveError(error: string, locale: AppLocale): string {
  const key = pilotRecordSaveErrorKey(error);
  if (!key) {
    return error;
  }

  const messages = locale === "fr" ? fr : en;
  return messages.operations.recordCard[key];
}

/** next-intl key under `operations.recordCard` for client components. */
export function pilotRecordSaveErrorTranslationKey(
  error: string,
): RecordCardErrorKey | null {
  return pilotRecordSaveErrorKey(error);
}
