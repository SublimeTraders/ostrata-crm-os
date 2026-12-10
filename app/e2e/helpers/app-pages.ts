import type { AppLocale } from "@/i18n/config";
import {
  APP_PATH_LOCALE_MAP,
  getAllMarketingPaths,
  getStaticLocalizedPath,
  type StaticPageKey,
} from "@/lib/i18n/marketing-slugs";

import { loadOptionalNavigationFixtures } from "./page-load";

export type AppPageTarget = {
  path: string;
  label: string;
  requiresAuth?: boolean;
  /** Visible text expected in a page heading after load. */
  expectedHeading?: RegExp;
  /** Extra selector that must become visible (in addition to `main`). */
  readySelector?: string;
};

const STATIC_PAGE_KEYS: StaticPageKey[] = ["help", "privacy", "terms", "docsApi", "docsMcp"];

const EXTRA_DASHBOARD_LOGICAL = [
  "/dashboard/import/history",
  "/dashboard/integrations/google",
  "/dashboard/integrations/telegram",
] as const;

const PLATFORM_ADMIN_LOGICAL = [
  "/admin/organizations",
  "/admin/accounts",
  "/admin/billing",
  "/admin/discount-codes",
  "/admin/feedback",
  "/admin/seo",
  "/admin/blog",
  "/admin/ai-prompts",
  "/admin/communications",
  "/admin/admins",
] as const;

function localizeLogicalPath(logicalPath: string, locale: AppLocale): string {
  const mapped = APP_PATH_LOCALE_MAP[logicalPath];
  if (mapped) {
    return mapped[locale];
  }
  return logicalPath;
}

export function localeFromProject(projectName: string): AppLocale {
  return projectName === "fr" ? "fr" : "en";
}

export function listPublicPageTargets(locale: AppLocale): AppPageTarget[] {
  const targets: AppPageTarget[] = [
    { path: "/", label: "home" },
    { path: localizeLogicalPath("/login", locale), label: "login" },
    { path: localizeLogicalPath("/register", locale), label: "register" },
  ];

  for (const key of STATIC_PAGE_KEYS) {
    targets.push({
      path: getStaticLocalizedPath(key, locale),
      label: key,
    });
  }

  for (const marketingPath of getAllMarketingPaths(locale)) {
    targets.push({
      path: marketingPath,
      label: marketingPath,
    });
  }

  return targets;
}

export function listDashboardPageTargets(locale: AppLocale): AppPageTarget[] {
  const paths = new Set<string>();

  for (const [logicalPath, localesMap] of Object.entries(APP_PATH_LOCALE_MAP)) {
    if (!logicalPath.startsWith("/dashboard")) continue;
    paths.add(localesMap[locale]);
  }

  for (const logicalPath of EXTRA_DASHBOARD_LOGICAL) {
    paths.add(localizeLogicalPath(logicalPath, locale));
  }

  return [...paths]
    .sort()
    .map((path) => ({
      path,
      label: path,
      requiresAuth: true,
    }));
}

export function listPlatformAdminPageTargets(locale: AppLocale): AppPageTarget[] {
  const headings: Record<(typeof PLATFORM_ADMIN_LOGICAL)[number], RegExp> = {
    "/admin/organizations": /organizations/i,
    "/admin/accounts": /accounts/i,
    "/admin/billing": /pricing|tarifs/i,
    "/admin/discount-codes": /discount codes|codes promo/i,
    "/admin/feedback": /feedback/i,
    "/admin/seo": /site seo|seo/i,
    "/admin/blog": /^blog$/i,
    "/admin/ai-prompts": /platform ai prompts/i,
    "/admin/communications": /communications/i,
    "/admin/admins": /platform admins|admins plateforme/i,
  };

  return PLATFORM_ADMIN_LOGICAL.map((logicalPath) => ({
    path: localizeLogicalPath(logicalPath, locale),
    label: logicalPath,
    requiresAuth: true,
    expectedHeading: headings[logicalPath],
    readySelector: ".platform-admin-page, .platform-admin-sidebar-nav",
  }));
}

export function listDynamicAuthenticatedTargets(locale: AppLocale): AppPageTarget[] {
  const targets: AppPageTarget[] = [];
  const fixtures = loadOptionalNavigationFixtures();

  if (fixtures?.recordListViewId) {
    const viewsBase = localizeLogicalPath("/dashboard/views", locale);
    targets.push({
      path: `${viewsBase}/${fixtures.recordListViewId}`,
      label: "live-view-detail",
      requiresAuth: true,
    });
  }

  if (fixtures?.organizationId) {
    const orgBase = localizeLogicalPath("/admin/organizations", locale);
    targets.push({
      path: `${orgBase}/${fixtures.organizationId}`,
      label: "platform-org-detail",
      requiresAuth: true,
      expectedHeading: /.+/,
      readySelector: ".platform-admin-page",
    });
  }

  return targets;
}

export const PLATFORM_NAV_LINK = /^(platform|plateforme)$/i;

export const PLATFORM_SIDEBAR_LABELS = {
  en: {
    organizations: /^organizations$/i,
    accounts: /^accounts$/i,
    pricing: /^pricing$/i,
    discountCodes: /^discount codes$/i,
    feedback: /^feedback and bugs$/i,
    seo: /^site seo$/i,
    blog: /^blog$/i,
    aiPrompts: /^ai prompts$/i,
    communications: /^communications$/i,
    admins: /^platform admins$/i,
  },
  fr: {
    organizations: /^organisations$/i,
    accounts: /^comptes$/i,
    pricing: /^tarifs$/i,
    discountCodes: /^codes promo$/i,
    feedback: /^retours et bugs$/i,
    seo: /^seo du site$/i,
    blog: /^blog$/i,
    aiPrompts: /^prompts ia$/i,
    communications: /^communications$/i,
    admins: /^admins plateforme$/i,
  },
} as const satisfies Record<AppLocale, Record<string, RegExp>>;
