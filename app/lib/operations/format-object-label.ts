import type { AppLocale } from "@/i18n/config";

const SINGULAR_LABELS_EN: Record<string, string> = {
  companies: "Company",
  contacts: "Contact",
  deals: "Deal",
  quotes: "Quote",
  tasks: "Task",
  events: "Event",
};

const SINGULAR_LABELS_FR: Record<string, string> = {
  companies: "Société",
  contacts: "Contact",
  deals: "Affaire",
  quotes: "Devis",
  tasks: "Tâche",
  events: "Événement",
};

const NEW_RECORD_NAMES_FR: Record<string, string> = {
  companies: "Nouvelle société",
  contacts: "Nouveau contact",
  deals: "Nouvelle affaire",
  quotes: "Nouveau devis",
  tasks: "Nouvelle tâche",
  events: "Nouvel événement",
};

const PLURAL_LABELS_FR: Record<string, string> = {
  companies: "sociétés",
  contacts: "contacts",
  deals: "affaires",
  quotes: "devis",
  tasks: "tâches",
  events: "événements",
};

/** Map display-name variants (incl. FR renames) back to canonical apiName keys. */
const OBJECT_KEY_ALIASES: Record<string, string> = {
  taches: "tasks",
  tâches: "tasks",
  tache: "tasks",
  tâche: "tasks",
  societes: "companies",
  sociétés: "companies",
  societe: "companies",
  société: "companies",
  affaires: "deals",
  affaire: "deals",
  evenements: "events",
  événements: "events",
  evenement: "events",
  événement: "events",
};

function foldAccents(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "");
}

/** Canonical standard-object apiName key from display name or apiName. */
export function canonicalStandardObjectApiName(schemaNameOrApi: string): string {
  const normalized = schemaNameOrApi.trim().toLowerCase();
  if (!normalized) {
    return normalized;
  }
  return (
    OBJECT_KEY_ALIASES[normalized] ??
    OBJECT_KEY_ALIASES[foldAccents(normalized)] ??
    foldAccents(normalized)
  );
}

function canonicalObjectKey(schemaNameOrApi: string): string {
  return canonicalStandardObjectApiName(schemaNameOrApi);
}

function singularLabelsFor(locale: AppLocale): Record<string, string> {
  return locale === "fr" ? SINGULAR_LABELS_FR : SINGULAR_LABELS_EN;
}

/** User-facing singular label for a schema name (e.g. Companies → Company). */
export function formatObjectSingular(
  schemaName: string,
  locale: AppLocale = "en",
  schemaApiName?: string,
): string {
  const key = canonicalObjectKey(schemaApiName?.trim() || schemaName);
  const override = singularLabelsFor(locale)[key];
  if (override) {
    return override;
  }

  const normalized = schemaName.trim().toLowerCase();
  if (normalized.endsWith("ies") && schemaName.length > 3) {
    return `${schemaName.slice(0, -3)}y`;
  }

  if (normalized.endsWith("s") && schemaName.length > 1) {
    return schemaName.slice(0, -1);
  }

  return schemaName;
}

/** User-facing plural label for a schema name (e.g. Companies → sociétés in FR). */
export function formatObjectPlural(
  schemaName: string,
  locale: AppLocale = "en",
  schemaApiName?: string,
): string {
  if (locale === "en") {
    return schemaName;
  }

  const key = canonicalObjectKey(schemaApiName?.trim() || schemaName);
  const override = PLURAL_LABELS_FR[key];
  if (override) {
    return override;
  }

  return schemaName;
}

export function formatNewRecordName(
  schemaName: string,
  locale: AppLocale = "en",
  schemaApiName?: string,
): string {
  const key = canonicalObjectKey(schemaApiName?.trim() || schemaName);
  if (locale === "fr") {
    const preset = NEW_RECORD_NAMES_FR[key];
    if (preset) {
      return preset;
    }
    return `Nouveau ${formatObjectSingular(schemaName, locale, schemaApiName).toLowerCase()}`;
  }
  return `New ${formatObjectSingular(schemaName, locale, schemaApiName)}`;
}
