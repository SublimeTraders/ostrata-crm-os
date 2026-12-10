import { defaultLocale, isAppLocale, type AppLocale } from "@/i18n/config";
import { localizeHref } from "@/lib/i18n/marketing-slugs";

export const FORGOT_PASSWORD_BASE = "/forgot-password";

export function parseForgotPasswordLocale(value: unknown): AppLocale {
  const raw = String(value ?? "").trim();
  return isAppLocale(raw) ? raw : defaultLocale;
}

export function forgotPasswordLogicalUrl(query?: {
  error?: string;
  notice?: string;
  email?: string;
  sent?: boolean;
  resent?: boolean;
  wait?: number;
}): string {
  const params = new URLSearchParams();
  if (query?.notice) {
    params.set("notice", query.notice);
  }
  if (query?.error) {
    params.set("error", query.error);
  }
  if (query?.email) {
    params.set("email", query.email);
  }
  if (query?.sent) {
    params.set("sent", "1");
  }
  if (query?.resent) {
    params.set("resent", "1");
  }
  if (typeof query?.wait === "number" && query.wait > 0) {
    params.set("wait", String(query.wait));
  }
  const qs = params.toString();
  return qs ? `${FORGOT_PASSWORD_BASE}?${qs}` : FORGOT_PASSWORD_BASE;
}

export function localizedForgotPasswordUrl(
  locale: AppLocale,
  query?: Parameters<typeof forgotPasswordLogicalUrl>[0],
): string {
  return localizeHref(forgotPasswordLogicalUrl(query), locale);
}

export function localizeForgotPasswordPath(path: string, locale: AppLocale): string {
  return localizeHref(path, locale);
}

export function verifyPageUrl(
  email: string,
  query?: { error?: string; sent?: boolean; resent?: boolean; wait?: number },
): string {
  return forgotPasswordLogicalUrl({
    notice: "verify_code",
    email,
    error: query?.error,
    sent: query?.sent,
    resent: query?.resent,
    wait: query?.wait,
  });
}
