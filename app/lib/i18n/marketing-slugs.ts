import type { AppLocale } from "@/i18n/config";
import { defaultLocale, locales } from "@/i18n/config";
import type { MarketingPageType } from "@/lib/site/pages/types";

export type MarketingSection = "features" | "use-cases" | "verticals";

export type StaticPageKey =
  | "home"
  | "blog"
  | "help"
  | "privacy"
  | "terms"
  | "docsApi"
  | "docsMcp"
  | "featuresIndex"
  | "pricing"
  | "guideConversationalCrm"
  | "guideAiCrm"
  | "guideSirenEnrichment"
  | "guideCrmMcp";

export type MarketingContentKey =
  | "operations"
  | "views"
  | "schema"
  | "permissions"
  | "integrations"
  | "mcp"
  | "api"
  | "workspaces"
  | "data-residency"
  | "ai-and-agents"
  | "web-forms"
  | "dashboards"
  | "notes"
  | "webhooks"
  | "data-export"
  | "data-import"
  | "french-registry"
  | "manage-deal-pipeline"
  | "log-calls-and-follow-ups"
  | "run-weekly-pipeline-review"
  | "hand-off-deals-safely"
  | "prep-for-customer-meetings"
  | "onboard-new-hires"
  | "sync-external-systems"
  | "capture-leads-with-forms"
  | "send-emails-from-operations"
  | "enrich-company-records"
  | "startups"
  | "small-business"
  | "freelancers";

type LocaleSlugEntry = {
  section: MarketingSection | null;
  slug: string;
};

type StaticPathEntry = Record<AppLocale, string>;

const MARKETING_SECTIONS: Record<MarketingSection, Record<AppLocale, string>> = {
  features: { en: "features", fr: "fonctionnalites" },
  "use-cases": { en: "use-cases", fr: "cas-d-usage" },
  verticals: { en: "verticals", fr: "secteurs" },
};

const MARKETING_SLUG_MAP: Record<
  MarketingContentKey,
  Record<AppLocale, LocaleSlugEntry>
> = {
  operations: {
    en: { section: "features", slug: "operations" },
    fr: { section: "features", slug: "centre-operations" },
  },
  views: {
    en: { section: "features", slug: "views" },
    fr: { section: "features", slug: "vues-dynamiques" },
  },
  schema: {
    en: { section: "features", slug: "schema" },
    fr: { section: "features", slug: "schema-personnalise" },
  },
  permissions: {
    en: { section: "features", slug: "permissions" },
    fr: { section: "features", slug: "permissions" },
  },
  integrations: {
    en: { section: "features", slug: "integrations" },
    fr: { section: "features", slug: "integrations" },
  },
  mcp: {
    en: { section: "features", slug: "mcp" },
    fr: { section: "features", slug: "mcp" },
  },
  api: {
    en: { section: "features", slug: "api" },
    fr: { section: "features", slug: "api" },
  },
  workspaces: {
    en: { section: "features", slug: "workspaces" },
    fr: { section: "features", slug: "espaces-de-travail" },
  },
  "data-residency": {
    en: { section: "features", slug: "data-residency" },
    fr: { section: "features", slug: "residence-des-donnees" },
  },
  "ai-and-agents": {
    en: { section: "features", slug: "ai-and-agents" },
    fr: { section: "features", slug: "ia-et-agents" },
  },
  "web-forms": {
    en: { section: "features", slug: "web-forms" },
    fr: { section: "features", slug: "formulaires-web" },
  },
  dashboards: {
    en: { section: "features", slug: "dashboards" },
    fr: { section: "features", slug: "tableaux-de-bord" },
  },
  notes: {
    en: { section: "features", slug: "notes" },
    fr: { section: "features", slug: "notes-sur-enregistrements" },
  },
  webhooks: {
    en: { section: "features", slug: "webhooks" },
    fr: { section: "features", slug: "webhooks" },
  },
  "data-export": {
    en: { section: "features", slug: "data-export" },
    fr: { section: "features", slug: "export-de-donnees" },
  },
  "data-import": {
    en: { section: "features", slug: "data-import" },
    fr: { section: "features", slug: "import-de-donnees" },
  },
  "french-registry": {
    en: { section: "features", slug: "french-registry" },
    fr: { section: "features", slug: "registre-entreprises-fr" },
  },
  "manage-deal-pipeline": {
    en: { section: "use-cases", slug: "manage-deal-pipeline" },
    fr: { section: "use-cases", slug: "gerer-pipeline-commercial" },
  },
  "log-calls-and-follow-ups": {
    en: { section: "use-cases", slug: "log-calls-and-follow-ups" },
    fr: { section: "use-cases", slug: "journaliser-appels-et-relances" },
  },
  "run-weekly-pipeline-review": {
    en: { section: "use-cases", slug: "run-weekly-pipeline-review" },
    fr: { section: "use-cases", slug: "revue-hebdomadaire-pipeline" },
  },
  "hand-off-deals-safely": {
    en: { section: "use-cases", slug: "hand-off-deals-safely" },
    fr: { section: "use-cases", slug: "transferer-affaires-en-securite" },
  },
  "prep-for-customer-meetings": {
    en: { section: "use-cases", slug: "prep-for-customer-meetings" },
    fr: { section: "use-cases", slug: "preparer-reunions-clients" },
  },
  "onboard-new-hires": {
    en: { section: "use-cases", slug: "onboard-new-hires" },
    fr: { section: "use-cases", slug: "integrer-nouveaux-collaborateurs" },
  },
  "sync-external-systems": {
    en: { section: "use-cases", slug: "sync-external-systems" },
    fr: { section: "use-cases", slug: "synchroniser-systemes-externes" },
  },
  "capture-leads-with-forms": {
    en: { section: "use-cases", slug: "capture-leads-with-forms" },
    fr: { section: "use-cases", slug: "capturer-des-leads-avec-formulaires" },
  },
  "send-emails-from-operations": {
    en: { section: "use-cases", slug: "send-emails-from-operations" },
    fr: { section: "use-cases", slug: "envoyer-des-emails-depuis-operations" },
  },
  "enrich-company-records": {
    en: { section: "use-cases", slug: "enrich-company-records" },
    fr: { section: "use-cases", slug: "enrichir-fiches-entreprises" },
  },
  startups: {
    en: { section: "verticals", slug: "startups" },
    fr: { section: "verticals", slug: "startups" },
  },
  "small-business": {
    en: { section: "verticals", slug: "small-business" },
    fr: { section: "verticals", slug: "petites-entreprises" },
  },
  freelancers: {
    en: { section: "verticals", slug: "freelancers" },
    fr: { section: "verticals", slug: "freelances" },
  },
};

const STATIC_PATHS: Record<StaticPageKey, StaticPathEntry> = {
  home: { en: "/", fr: "/" },
  blog: { en: "/blog", fr: "/blog" },
  help: { en: "/help", fr: "/aide" },
  privacy: { en: "/privacy", fr: "/confidentialite" },
  terms: { en: "/terms", fr: "/conditions" },
  docsApi: { en: "/docs/api", fr: "/docs/api" },
  docsMcp: { en: "/docs/mcp", fr: "/docs/mcp" },
  featuresIndex: { en: "/features", fr: "/fonctionnalites" },
  pricing: { en: "/plans", fr: "/plans" },
  guideConversationalCrm: {
    en: "/conversational-crm-smb",
    fr: "/crm-conversationnel-pme",
  },
  guideAiCrm: {
    en: "/ai-crm-smb",
    fr: "/crm-ia-pme",
  },
  guideSirenEnrichment: {
    en: "/siren-crm-enrichment",
    fr: "/enrichissement-siren-crm",
  },
  guideCrmMcp: {
    en: "/crm-mcp",
    fr: "/crm-mcp",
  },
};

/** English logical path → localized bare path (no locale prefix). */
export const APP_PATH_LOCALE_MAP: Record<string, Record<AppLocale, string>> = {
  "/dashboard": { en: "/dashboard", fr: "/tableau-de-bord" },
  "/dashboard/operations": { en: "/dashboard/operations", fr: "/tableau-de-bord/operations" },
  "/dashboard/views": { en: "/dashboard/views", fr: "/tableau-de-bord/vues" },
  "/dashboard/views/dashboards": {
    en: "/dashboard/views/dashboards",
    fr: "/tableau-de-bord/vues/dashboards",
  },
  "/dashboard/chat": { en: "/dashboard/chat", fr: "/tableau-de-bord/chat" },
  "/dashboard/settings": { en: "/dashboard/settings", fr: "/tableau-de-bord/parametres" },
  "/dashboard/billing": { en: "/dashboard/billing", fr: "/tableau-de-bord/facturation" },
  "/onboarding/payment": { en: "/onboarding/payment", fr: "/prise-en-main/paiement" },
  "/onboarding/plans": { en: "/onboarding/plans", fr: "/prise-en-main/offres" },
  "/onboarding/trial": { en: "/onboarding/trial", fr: "/prise-en-main/essai" },
  "/onboarding/create": { en: "/onboarding/create", fr: "/prise-en-main/creer" },
  "/onboarding/join": { en: "/onboarding/join", fr: "/prise-en-main/rejoindre" },
  "/pricing": { en: "/plans", fr: "/plans" },
  "/plans": { en: "/plans", fr: "/plans" },
  "/conversational-crm-smb": {
    en: "/conversational-crm-smb",
    fr: "/crm-conversationnel-pme",
  },
  "/ai-crm-smb": {
    en: "/ai-crm-smb",
    fr: "/crm-ia-pme",
  },
  "/siren-crm-enrichment": {
    en: "/siren-crm-enrichment",
    fr: "/enrichissement-siren-crm",
  },
  "/crm-mcp": {
    en: "/crm-mcp",
    fr: "/crm-mcp",
  },
  "/dashboard/objects": { en: "/dashboard/objects", fr: "/tableau-de-bord/objets" },
  "/dashboard/fields": { en: "/dashboard/fields", fr: "/tableau-de-bord/champs" },
  "/dashboard/forms": { en: "/dashboard/forms", fr: "/tableau-de-bord/formulaires" },
  "/dashboard/members": { en: "/dashboard/members", fr: "/tableau-de-bord/membres" },
  "/dashboard/permissions": {
    en: "/dashboard/permissions",
    fr: "/tableau-de-bord/permissions",
  },
  "/dashboard/integrations": {
    en: "/dashboard/integrations",
    fr: "/tableau-de-bord/integrations",
  },
  "/dashboard/integrations/google": {
    en: "/dashboard/integrations/google",
    fr: "/tableau-de-bord/integrations/google",
  },
  "/dashboard/integrations/telegram": {
    en: "/dashboard/integrations/telegram",
    fr: "/tableau-de-bord/integrations/telegram",
  },
  "/dashboard/integrations/registry": {
    en: "/dashboard/integrations/registry",
    fr: "/tableau-de-bord/integrations/registry",
  },
  "/dashboard/import": { en: "/dashboard/import", fr: "/tableau-de-bord/import" },
  "/dashboard/import/history": {
    en: "/dashboard/import/history",
    fr: "/tableau-de-bord/import/historique",
  },
  "/dashboard/export": { en: "/dashboard/export", fr: "/tableau-de-bord/export" },
  "/dashboard/ai-and-agents": {
    en: "/dashboard/ai-and-agents",
    fr: "/tableau-de-bord/ia-et-agents",
  },
  "/dashboard/api": { en: "/dashboard/api", fr: "/tableau-de-bord/api" },
  "/dashboard/webhooks": {
    en: "/dashboard/webhooks",
    fr: "/tableau-de-bord/webhooks",
  },
  "/dashboard/logs": {
    en: "/dashboard/logs",
    fr: "/tableau-de-bord/journaux",
  },
  "/dashboard/approvals": { en: "/dashboard/approvals", fr: "/tableau-de-bord/approvals" },
  "/dashboard/personal/settings": {
    en: "/dashboard/personal/settings",
    fr: "/tableau-de-bord/personnel/parametres",
  },
  "/dashboard/personal/connect": {
    en: "/dashboard/personal/connect",
    fr: "/tableau-de-bord/personnel/connexion",
  },
  "/dashboard/personal/mcp": {
    en: "/dashboard/personal/mcp",
    fr: "/tableau-de-bord/personnel/mcp",
  },
  "/dashboard/personal/ai": {
    en: "/dashboard/personal/ai",
    fr: "/tableau-de-bord/personnel/ia",
  },
  "/dashboard/personal": { en: "/dashboard/personal", fr: "/tableau-de-bord/personnel" },
  "/login": { en: "/login", fr: "/connexion" },
  "/register": { en: "/register", fr: "/inscription" },
  "/forgot-password": { en: "/forgot-password", fr: "/mot-de-passe-oublie" },
  "/onboarding": { en: "/onboarding", fr: "/prise-en-main" },
  "/blog": { en: "/blog", fr: "/blog" },
  "/help": { en: "/help", fr: "/aide" },
  "/privacy": { en: "/privacy", fr: "/confidentialite" },
  "/terms": { en: "/terms", fr: "/conditions" },
  "/docs/api": { en: "/docs/api", fr: "/docs/api" },
  "/docs/mcp": { en: "/docs/mcp", fr: "/docs/mcp" },
};

export function detectLocaleFromPathname(pathname: string): AppLocale {
  if (pathname === "/fr" || pathname.startsWith("/fr/")) {
    return "fr";
  }
  return defaultLocale;
}

export function toLogicalPathname(pathname: string): string {
  const locale = detectLocaleFromPathname(pathname);
  const bare = stripLocalePrefix(pathname, locale);

  for (const entries of Object.values(STATIC_PATHS)) {
    if (bare === entries.en || bare === entries.fr) {
      return entries.en;
    }
  }

  for (const entries of Object.values(MARKETING_SLUG_MAP)) {
    for (const loc of locales) {
      const entry = entries[loc];
      if (!entry.section) continue;
      const sectionPath = MARKETING_SECTIONS[entry.section][loc];
      const localizedPath = `/${sectionPath}/${entry.slug}`;
      if (bare === localizedPath) {
        const enEntry = entries.en;
        const enSection = MARKETING_SECTIONS[enEntry.section!].en;
        return `/${enSection}/${enEntry.slug}`;
      }
    }
  }

  const mappings = Object.entries(APP_PATH_LOCALE_MAP).sort(
    (a, b) => b[1].en.length - a[1].en.length,
  );

  for (const [enPath, localesMap] of mappings) {
    if (bare === localesMap.en || bare === localesMap.fr) {
      return enPath;
    }
    if (bare.startsWith(`${localesMap.en}/`)) {
      return enPath + bare.slice(localesMap.en.length);
    }
    if (bare.startsWith(`${localesMap.fr}/`)) {
      return enPath + bare.slice(localesMap.fr.length);
    }
  }

  return bare;
}

const MARKETING_TYPE_TO_SECTION: Record<MarketingPageType, MarketingSection> = {
  feature: "features",
  "use-case": "use-cases",
  vertical: "verticals",
};

export function getMarketingSectionPath(
  section: MarketingSection,
  locale: AppLocale,
): string {
  return `/${MARKETING_SECTIONS[section][locale]}`;
}

export function buildMarketingLocalizedPath(
  canonicalKey: MarketingContentKey,
  locale: AppLocale,
): string {
  const entry = MARKETING_SLUG_MAP[canonicalKey][locale];
  const section = entry.section;
  if (!section) return "/";
  const prefix = locale === defaultLocale ? "" : `/${locale}`;
  return `${prefix}/${MARKETING_SECTIONS[section][locale]}/${entry.slug}`;
}

export function resolveMarketingCanonicalKey(
  type: MarketingPageType,
  localeSlug: string,
  locale: AppLocale,
): MarketingContentKey | null {
  const section = MARKETING_TYPE_TO_SECTION[type];
  for (const [key, entries] of Object.entries(MARKETING_SLUG_MAP) as [
    MarketingContentKey,
    Record<AppLocale, LocaleSlugEntry>,
  ][]) {
    const entry = entries[locale];
    if (entry.section === section && entry.slug === localeSlug) {
      return key;
    }
  }
  return null;
}

/**
 * Resolve a marketing page key from a URL slug, accepting the active-locale
 * slug or the English canonical slug (so /fr/cas-d-usage/english-slug still
 * resolves and can redirect to the localized path).
 */
export function resolveMarketingCanonicalKeyLoose(
  type: MarketingPageType,
  localeSlug: string,
  locale: AppLocale,
): MarketingContentKey | null {
  return (
    resolveMarketingCanonicalKey(type, localeSlug, locale) ??
    (locale === defaultLocale
      ? null
      : resolveMarketingCanonicalKey(type, localeSlug, defaultLocale))
  );
}

export function getMarketingLocaleSlug(
  canonicalKey: MarketingContentKey,
  locale: AppLocale,
): string {
  return MARKETING_SLUG_MAP[canonicalKey][locale].slug;
}

export function listMarketingCanonicalKeys(type: MarketingPageType): MarketingContentKey[] {
  const section = MARKETING_TYPE_TO_SECTION[type];
  return (Object.entries(MARKETING_SLUG_MAP) as [
    MarketingContentKey,
    Record<AppLocale, LocaleSlugEntry>,
  ][])
    .filter(([, entries]) => entries.en.section === section)
    .map(([key]) => key);
}

export function getStaticLocalizedPath(key: StaticPageKey, locale: AppLocale): string {
  const path = STATIC_PATHS[key][locale];
  if (locale === defaultLocale) {
    return path;
  }
  if (path === "/") {
    return `/${locale}`;
  }
  return path.startsWith("/") ? `/${locale}${path}` : `/${locale}/${path}`;
}

export function getStaticPageKeyFromPath(path: string, locale: AppLocale): StaticPageKey | null {
  const normalized = stripLocalePrefix(path, locale);
  for (const [key, entries] of Object.entries(STATIC_PATHS) as [StaticPageKey, StaticPathEntry][]) {
    if (entries[locale] === normalized || entries.en === normalized) {
      return key;
    }
  }
  return null;
}

export function stripLocalePrefix(path: string, locale: AppLocale): string {
  if (locale === defaultLocale) return path;
  if (path === `/${locale}`) return "/";
  if (path.startsWith(`/${locale}/`)) {
    return path.slice(locale.length + 1);
  }
  return path;
}

export function withLocalePrefix(path: string, locale: AppLocale): string {
  if (locale === defaultLocale) return path;
  if (path === "/") return `/${locale}`;
  return `/${locale}${path}`;
}

export function getAllMarketingPaths(locale: AppLocale): string[] {
  return (Object.keys(MARKETING_SLUG_MAP) as MarketingContentKey[]).map((key) =>
    buildMarketingLocalizedPath(key, locale),
  );
}

export function getCanonicalKeyFromEnglishPath(path: string): MarketingContentKey | null {
  const featureMatch = path.match(/^\/features\/([^/]+)$/);
  if (featureMatch) {
    return resolveMarketingCanonicalKey("feature", featureMatch[1]!, defaultLocale);
  }
  const useCaseMatch = path.match(/^\/use-cases\/([^/]+)$/);
  if (useCaseMatch) {
    return resolveMarketingCanonicalKey("use-case", useCaseMatch[1]!, defaultLocale);
  }
  const verticalMatch = path.match(/^\/verticals\/([^/]+)$/);
  if (verticalMatch) {
    return resolveMarketingCanonicalKey("vertical", verticalMatch[1]!, defaultLocale);
  }
  return null;
}

export function localizeHref(href: string, targetLocale: AppLocale): string {
  const hashIndex = href.indexOf("#");
  const hash = hashIndex >= 0 ? href.slice(hashIndex) : "";
  const withoutHash = hashIndex >= 0 ? href.slice(0, hashIndex) : href;
  const queryIndex = withoutHash.indexOf("?");
  const pathname = queryIndex >= 0 ? withoutHash.slice(0, queryIndex) : withoutHash;
  const query = queryIndex >= 0 ? withoutHash.slice(queryIndex) : "";
  return `${localizePathname(pathname, targetLocale)}${query}${hash}`;
}

export function localizePathname(pathname: string, targetLocale: AppLocale): string {
  const logical = toLogicalPathname(pathname);

  const marketingKey = getCanonicalKeyFromEnglishPath(logical);
  if (marketingKey) {
    return buildMarketingLocalizedPath(marketingKey, targetLocale);
  }

  const staticKey = getStaticPageKeyFromPath(logical, defaultLocale);
  if (staticKey) {
    return getStaticLocalizedPath(staticKey, targetLocale);
  }

  const dashboardMappings = Object.entries(APP_PATH_LOCALE_MAP).sort(
    (a, b) => b[1].en.length - a[1].en.length,
  );

  for (const [enPath, localesMap] of dashboardMappings) {
    if (logical === enPath) {
      return withLocalePrefix(localesMap[targetLocale], targetLocale);
    }
    if (logical.startsWith(`${enPath}/`)) {
      const suffix = logical.slice(enPath.length);
      return withLocalePrefix(localesMap[targetLocale] + suffix, targetLocale);
    }
  }

  return withLocalePrefix(logical, targetLocale);
}
