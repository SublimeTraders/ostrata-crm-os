"use client";

import type { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/config";
import {
  setClientMarketingLocaleCookie,
  setClientUiLocaleCookie,
} from "@/lib/i18n/locale-cookie";
import {
  localizePathname,
  toLogicalPathname,
} from "@/lib/i18n/marketing-slugs";

type IntlRouter = Pick<ReturnType<typeof useRouter>, "replace">;

/** Switch app UI locale (personal settings). Persists OSTRATA_UI_LOCALE. */
export function switchAppLocale(
  nextLocale: AppLocale,
  currentLocale: AppLocale,
  pathname: string,
  router: IntlRouter,
): void {
  if (nextLocale === currentLocale) {
    return;
  }

  setClientUiLocaleCookie(nextLocale);
  setClientMarketingLocaleCookie(nextLocale);

  router.replace(pathname as Parameters<IntlRouter["replace"]>[0], {
    locale: nextLocale,
  });
}

function isBlogArticleLogicalPath(logical: string): boolean {
  return /^\/blog\/[^/]+\/?$/.test(logical);
}

function pathnameFromHref(href: string): string | null {
  const trimmed = href.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/")) return trimmed;
  try {
    return new URL(trimmed).pathname;
  } catch {
    return null;
  }
}

/**
 * Resolve the URL to open when switching marketing locale.
 * Prefers embedded / hreflang alternates (needed for blog posts with per-locale slugs).
 */
export function resolveMarketingLocaleSwitchHref(input: {
  nextLocale: AppLocale;
  sourcePath: string;
  search?: string;
  /** Absolute or path-only alternate from page data or `<link rel="alternate">`. */
  alternateHref?: string | null;
}): string {
  const search = input.search ?? "";
  const logical = toLogicalPathname(input.sourcePath);

  const alternatePath = input.alternateHref
    ? pathnameFromHref(input.alternateHref)
    : null;
  if (alternatePath) {
    return `${alternatePath}${search}`;
  }

  // Blog articles use per-locale slugs; without an alternate, land on the index.
  if (isBlogArticleLogicalPath(logical)) {
    return `${localizePathname("/blog", input.nextLocale)}${search}`;
  }

  return `${localizePathname(input.sourcePath, input.nextLocale)}${search}`;
}

function readEmbeddedLocaleAlternate(nextLocale: AppLocale): string | null {
  if (typeof document === "undefined") return null;
  const node = document.getElementById("ostrata-locale-alternates");
  if (!node?.textContent?.trim()) return null;
  try {
    const data = JSON.parse(node.textContent) as Record<string, unknown>;
    const value = data[nextLocale];
    return typeof value === "string" && value.trim() ? value.trim() : null;
  } catch {
    return null;
  }
}

function readHreflangAlternate(nextLocale: AppLocale): string | null {
  if (typeof document === "undefined") return null;
  const selector = `link[rel="alternate"][hreflang="${nextLocale}"]`;
  const node = document.querySelector(selector);
  if (!(node instanceof HTMLLinkElement)) return null;
  return node.getAttribute("href") || node.href || null;
}

/**
 * Switch marketing-site locale (navbar switcher).
 * Onboarding is logged-in + shows this switcher — also persist UI locale so
 * entering the dashboard later does not snap language back.
 * Uses the browser pathname so dynamic routes never keep next-intl `[slug]` templates.
 */
export function switchMarketingLocale(
  nextLocale: AppLocale,
  currentLocale: AppLocale,
  pathname: string,
): void {
  if (nextLocale === currentLocale) {
    return;
  }

  const sourcePath =
    typeof window !== "undefined" ? window.location.pathname : pathname;
  const logical = toLogicalPathname(sourcePath);

  setClientMarketingLocaleCookie(nextLocale);
  if (logical.startsWith("/onboarding")) {
    setClientUiLocaleCookie(nextLocale);
  }

  const search =
    typeof window !== "undefined" ? window.location.search : "";
  const href = resolveMarketingLocaleSwitchHref({
    nextLocale,
    sourcePath,
    search,
    alternateHref:
      readEmbeddedLocaleAlternate(nextLocale) ?? readHreflangAlternate(nextLocale),
  });
  window.location.assign(href);
}
