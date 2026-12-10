import type { Page } from "@playwright/test";

import {
  APP_PATH_LOCALE_MAP,
  getAllMarketingPaths,
  getStaticLocalizedPath,
  type StaticPageKey,
} from "@/lib/i18n/marketing-slugs";

import en from "../../messages/en.json";
import fr from "../../messages/fr.json";

export type FrenchPageTarget = {
  path: string;
  label: string;
  /** Scan only site chrome (nav/header/footer), not main content. */
  chromeOnly?: boolean;
  /** Requires authenticated session. */
  requiresAuth?: boolean;
  /** Skip user-defined rows in configure admin tables (form names, custom profiles, etc.). */
  skipUserTableRows?: boolean;
};

const STATIC_PAGE_KEYS: StaticPageKey[] = ["help", "privacy", "terms", "docsApi", "docsMcp"];

const BRAND_AND_TECH_ALLOWLIST = new Set([
  "OSTRATA",
  "Pilot",
  "CRM",
  "API",
  "REST",
  "Google",
  "Telegram",
  "Gmail",
  "CSV",
  "Excel",
  "JSON",
  "HTTP",
  "OAuth",
  "Zapier",
  "EU",
  "GDPR",
  "RLS",
  "UUID",
  "URL",
  "ID",
]);

function stripFrenchLocalePrefix(path: string): string {
  if (path === "/fr") return "/";
  if (path.startsWith("/fr/")) return path.slice(3);
  return path;
}

export function listFrenchPublicPageTargets(): FrenchPageTarget[] {
  const targets: FrenchPageTarget[] = [
    { path: "/", label: "home" },
    { path: "/connexion", label: "login" },
    { path: "/inscription", label: "register" },
  ];

  for (const key of STATIC_PAGE_KEYS) {
    targets.push({
      path: stripFrenchLocalePrefix(getStaticLocalizedPath(key, "fr")),
      label: key,
      chromeOnly: key === "docsApi" || key === "docsMcp",
    });
  }

  for (const marketingPath of getAllMarketingPaths("fr")) {
    targets.push({
      path: stripFrenchLocalePrefix(marketingPath),
      label: marketingPath,
      chromeOnly: false,
    });
  }

  return targets;
}

export function listFrenchDashboardPageTargets(): FrenchPageTarget[] {
  const paths = new Set<string>();

  for (const [logicalPath, localesMap] of Object.entries(APP_PATH_LOCALE_MAP)) {
    if (!logicalPath.startsWith("/dashboard")) continue;
    paths.add(localesMap.fr);
  }

  return [...paths]
    .sort()
    .map((path) => ({
      path,
      label: path,
      requiresAuth: true,
      skipUserTableRows: !path.includes("/personnel"),
    }));
}

function collectLeafStrings(value: unknown, prefix = ""): Record<string, string> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return prefix ? { [prefix]: String(value) } : {};
  }

  const out: Record<string, string> = {};
  for (const [key, child] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (child !== null && typeof child === "object" && !Array.isArray(child)) {
      Object.assign(out, collectLeafStrings(child, path));
    } else if (typeof child === "string" && child.trim()) {
      out[path] = child;
    }
  }
  return out;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** English UI strings that must not appear on French surfaces (when fr differs). */
export function buildForbiddenEnglishUiStrings(): string[] {
  const uiNamespaces = [
    "common",
    "nav",
    "navMenus",
    "footer",
    "auth",
    "dashboard",
    "admin",
    "errors",
    "forms",
    "landing",
    "personalSettings",
    "help",
    "views",
    "configure",
  ] as const;

  const forbidden = new Set<string>();

  for (const namespace of uiNamespaces) {
    const enBranch = en[namespace as keyof typeof en];
    const frBranch = fr[namespace as keyof typeof fr];
    if (!enBranch || !frBranch) continue;

    const enLeaves = collectLeafStrings(enBranch, namespace);
    const frLeaves = collectLeafStrings(frBranch, namespace);

    for (const [key, enValue] of Object.entries(enLeaves)) {
      const frValue = frLeaves[key];
      if (!frValue || frValue === enValue) continue;
      if (namespace === "configure") {
        if (
          key.startsWith("configure.roles.") ||
          key.startsWith("configure.eyebrows.") ||
          key.startsWith("configure.settingsForm.details.")
        ) {
          continue;
        }
        if (enValue.length < 8) continue;
      }
      if (enValue.length < 5) continue;
      if (/^[\d\s{}./:@_-]+$/.test(enValue)) continue;
      if (BRAND_AND_TECH_ALLOWLIST.has(enValue)) continue;
      if (enValue === "Email") continue;
      forbidden.add(enValue);
    }
  }

  for (const phrase of [
    "Sign in",
    "Sign up",
    "Get started",
    "Create account",
    "Something went wrong",
    "Live Views",
    "Back to Operations",
    "Workspace settings",
    "Don't have an account?",
    "Forgot password?",
    "Reset your password",
    "Reset password",
    "Back to sign in",
    "Continue to sign in",
    "Password changed",
    "Choose a new password",
    "This password was already used on your account. Choose a new one you have not used before.",
    "Verification code",
    "Resend reset email",
    "Slash commands",
  ]) {
    forbidden.add(phrase);
  }

  return [...forbidden].sort((a, b) => b.length - a.length);
}

export function findEnglishLeaks(text: string, forbidden: string[]): string[] {
  const normalized = text.replace(/\s+/g, " ").trim();
  const hits: string[] = [];

  for (const phrase of forbidden) {
    if (phrase === "English") continue;

    if (phrase.length >= 12) {
      if (normalized.includes(phrase)) hits.push(phrase);
      continue;
    }

    const pattern = new RegExp(`(?:^|[\\s"'“”([{<])${escapeRegExp(phrase)}(?:$|[\\s"'”)\\]}>,.;:!?])`, "i");
    if (pattern.test(normalized)) hits.push(phrase);
  }

  return hits;
}

function localeCookieDomain(): string {
  const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";
  return new URL(baseURL).hostname;
}

export async function ensureFrenchLocale(page: Page) {
  await page.context().addCookies([
    {
      name: "NEXT_LOCALE",
      value: "fr",
      domain: localeCookieDomain(),
      path: "/",
    },
  ]);
}

async function extractVisibleText(
  page: Page,
  chromeOnly: boolean,
  skipUserTableRows: boolean,
): Promise<string> {
  return page.evaluate(
    ({ scopeChromeOnly, skipRows }) => {
    const skipSelector =
      'script, style, noscript, svg, [aria-hidden="true"], pre, code, [data-pilot-demo], .pilot-demo, .api-docs-endpoint, .api-docs-section, .locale-switcher, [data-landing-demo], .landing-demo' +
      (skipRows ? ", .platform-admin-section table tbody" : "");

    function isVisible(element: Element): boolean {
      const style = window.getComputedStyle(element);
      if (style.display === "none" || style.visibility === "hidden") return false;
      const rect = element.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    }

    function collectFrom(root: ParentNode): string[] {
      const chunks: string[] = [];
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node) {
        const parent = node.parentElement;
        if (parent && !parent.closest(skipSelector) && isVisible(parent)) {
          const value = node.textContent?.trim();
          if (value) chunks.push(value);
        }
        node = walker.nextNode();
      }
      return chunks;
    }

    if (scopeChromeOnly) {
      const chromeRoots = [
        document.querySelector("header"),
        document.querySelector("nav"),
        document.querySelector("footer"),
        document.querySelector('[data-site-shell]'),
      ].filter(Boolean) as Element[];

      if (chromeRoots.length === 0) {
        return collectFrom(document.body).join(" ");
      }
      return chromeRoots.flatMap((root) => collectFrom(root)).join(" ");
    }

    return collectFrom(document.body).join(" ");
  },
    { scopeChromeOnly: chromeOnly, skipRows: skipUserTableRows },
  );
}

export async function auditFrenchPage(
  page: Page,
  target: FrenchPageTarget,
  forbidden: string[],
): Promise<{ leaks: string[]; lang: string | null }> {
  await ensureFrenchLocale(page);
  const response = await page.goto(target.path, { waitUntil: "domcontentloaded" });
  if (!response || response.status() >= 400) {
    throw new Error(`${target.label} (${target.path}) returned HTTP ${response?.status() ?? "no response"}`);
  }

  await page.waitForTimeout(500);
  await page.waitForFunction(() => document.documentElement.lang === "fr", undefined, {
    timeout: 5_000,
  }).catch(() => {
    /* LocaleDocument may still be applying */
  });

  const lang = await page.locator("html").getAttribute("lang");
  const text = await extractVisibleText(
    page,
    target.chromeOnly ?? false,
    target.skipUserTableRows ?? false,
  );
  const leaks = findEnglishLeaks(text, forbidden);

  return { leaks, lang };
}
