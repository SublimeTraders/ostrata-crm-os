import type { AppLocale } from "@/i18n/config";
import {
  detectLocaleFromPathname,
  localizePathname,
  toLogicalPathname,
} from "@/lib/i18n/marketing-slugs";

export { detectLocaleFromPathname, toLogicalPathname };

export function isProtectedAppPath(pathname: string): boolean {
  const logical = toLogicalPathname(pathname);
  return (
    logical.startsWith("/dashboard") ||
    logical.startsWith("/admin") ||
    logical.startsWith("/onboarding") ||
    logical.startsWith("/account")
  );
}

/**
 * Paths where OSTRATA_UI_LOCALE may rewrite the URL / NEXT_LOCALE.
 * Onboarding shows the marketing locale switcher — exclude it so language
 * changes are not snapped back by personal UI locale.
 */
export function isAppUiLocaleEnforcedPath(pathname: string): boolean {
  const logical = toLogicalPathname(pathname);
  return logical.startsWith("/dashboard") || logical.startsWith("/admin");
}

export function isTenantSurfacePath(pathname: string): boolean {
  const logical = toLogicalPathname(pathname);
  return logical.startsWith("/dashboard") || logical.startsWith("/onboarding");
}

export function isPublicAuthEntryPath(pathname: string): boolean {
  const logical = toLogicalPathname(pathname);
  return (
    logical === "/" ||
    logical === "/login" ||
    logical.startsWith("/register") ||
    logical.startsWith("/forgot-password")
  );
}

export function localizedAuthPath(
  logicalPath:
    | "/login"
    | "/onboarding"
    | "/onboarding/payment"
    | "/dashboard/operations",
  locale: AppLocale,
): string {
  return localizePathname(logicalPath, locale);
}
