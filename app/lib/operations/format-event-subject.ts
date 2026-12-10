import type { AppLocale } from "@/i18n/config";
import { scoreLookupNameMatch } from "@/lib/operations/enrich-lookup-fields-from-text";
import { lookupDisplayKey } from "@/lib/operations/record-display";
import { EVENT_CONTACT_FIELD, EVENT_SUBJECT_FIELD } from "@/lib/workspace/events-schema";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const GENERIC_SUBJECT_EN_RE =
  /^(?:meet(?:ing)?|call|session|sync|catch[- ]?up|demo)\s+with\s+(.+)$/i;
const GENERIC_SUBJECT_FR_RE =
  /^(?:réunion|reunion|rendez[- ]?vous|appel)\s+(?:avec\s+)?(.+)$/i;

export function titleCasePersonName(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

export function formatEventSubjectFromContact(
  contactName: string,
  locale: AppLocale = "en",
): string {
  const display = titleCasePersonName(contactName);
  return locale === "fr" ? `Réunion avec ${display}` : `Meet with ${display}`;
}

export function isGenericEventSubject(subject: string): boolean {
  const trimmed = subject.trim();
  if (!trimmed) {
    return true;
  }
  if (/^(?:meeting|meet|call|réunion|reunion|rdv|rendez[- ]?vous)$/i.test(trimmed)) {
    return true;
  }
  return GENERIC_SUBJECT_EN_RE.test(trimmed) || GENERIC_SUBJECT_FR_RE.test(trimmed);
}

export function contactNameFromGenericSubject(subject: string): string | null {
  const trimmed = subject.trim();
  const en = trimmed.match(GENERIC_SUBJECT_EN_RE);
  if (en?.[1]) {
    return en[1].trim();
  }
  const fr = trimmed.match(GENERIC_SUBJECT_FR_RE);
  if (fr?.[1]) {
    return fr[1].trim();
  }
  return null;
}

function resolvedContactDisplay(values: Record<string, string>): string {
  return (
    values[lookupDisplayKey(EVENT_CONTACT_FIELD)]?.trim() ||
    values[EVENT_CONTACT_FIELD]?.trim() ||
    ""
  );
}

/** Keep Events subject aligned with the resolved contact display name. */
export function syncEventSubjectWithContact(
  values: Record<string, string>,
  locale: AppLocale = "en",
): Record<string, string> {
  const contactDisplay = resolvedContactDisplay(values);
  if (!contactDisplay || UUID_RE.test(contactDisplay)) {
    return values;
  }

  const subject = values[EVENT_SUBJECT_FIELD]?.trim() ?? "";
  if (!subject || isGenericEventSubject(subject)) {
    return {
      ...values,
      [EVENT_SUBJECT_FIELD]: formatEventSubjectFromContact(contactDisplay, locale),
    };
  }

  const embedded = contactNameFromGenericSubject(subject);
  if (embedded && scoreLookupNameMatch(embedded, contactDisplay) > 0) {
    return {
      ...values,
      [EVENT_SUBJECT_FIELD]: formatEventSubjectFromContact(contactDisplay, locale),
    };
  }

  return values;
}
