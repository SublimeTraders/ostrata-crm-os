import type { AppLocale } from "@/i18n/config";
import { localizeHref } from "@/lib/i18n/marketing-slugs";

function localeOrEn(value?: string | null): AppLocale {
  return value === "fr" ? "fr" : "en";
}

export function buildMemberInviteUrl(
  origin: string,
  token: string,
  locale?: string | null,
): string {
  const base = origin.replace(/\/$/, "");
  return `${base}${localizeHref(`/join/${token}`, localeOrEn(locale))}`;
}
