import type { AppLocale } from "@/i18n/config";

/**
 * Embeds same-origin locale alternate paths for the marketing locale switcher.
 * Prefer this over metadata hreflang absolute URLs (host can differ in local/preview).
 */
export function LocaleAlternatesData({
  paths,
}: {
  paths: Partial<Record<AppLocale, string>>;
}) {
  return (
    <script
      id="ostrata-locale-alternates"
      type="application/json"
      // JSON only — no user HTML.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(paths) }}
    />
  );
}
