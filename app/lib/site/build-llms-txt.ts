import { locales } from "@/i18n/config";
import type { AppLocale } from "@/i18n/config";
import { listPageSeoOverrides, mergeEffectiveSeo } from "@/lib/site/resolve-page-metadata";
import {
  getLocalizedRegistryPath,
  listCanonicalRegistryKeys,
  resolveCanonicalKeyFromPath,
} from "@/lib/site/site-page-locale";
import type { SitePageType } from "@/lib/site/site-page-registry";
import { SITE_PAGE_REGISTRY } from "@/lib/site/site-page-registry";
import { absoluteUrl } from "@/lib/site/site-origin";
import { buildGuideDefinitionAndFaqForLlms } from "@/lib/site/build-llms-full-txt";

/** llmstxt.org H2 section order (Optional last). */
const SECTION_ORDER: SitePageType[] = [
  "home",
  "guide",
  "feature",
  "use-case",
  "vertical",
  "doc",
  "legal",
];

const SECTION_HEADINGS: Record<SitePageType, string> = {
  home: "Home",
  guide: "Guides",
  feature: "Features",
  "use-case": "Use cases",
  vertical: "Verticals",
  doc: "Docs",
  legal: "Legal",
};

type LlmsEntry = {
  type: SitePageType;
  locale: AppLocale;
  title: string;
  url: string;
  notes: string;
};

function registryEntryForKey(canonicalKey: string) {
  const enPath = getLocalizedRegistryPath(canonicalKey, "en");
  return (
    SITE_PAGE_REGISTRY.find(
      (e) => e.path === enPath || resolveCanonicalKeyFromPath(e.path) === canonicalKey,
    ) ?? null
  );
}

function linkTitle(label: string, locale: AppLocale): string {
  return locale === "fr" ? `${label} (FR)` : label;
}

/** Build llmstxt.org-compliant markdown (H1, blockquote, H2 file lists with [name](url)). */
export async function buildLlmsTxtMarkdown(): Promise<string> {
  const overrides = await listPageSeoOverrides();
  const overrideByKeyLocale = new Map(
    overrides.map((row) => [`${row.canonical_key}:${row.locale}`, row]),
  );

  const bySection = new Map<SitePageType, LlmsEntry[]>();
  for (const type of SECTION_ORDER) bySection.set(type, []);
  const optionalHelp: LlmsEntry[] = [];

  for (const canonicalKey of listCanonicalRegistryKeys()) {
    const registryEntry = registryEntryForKey(canonicalKey);
    if (!registryEntry) continue;

    for (const locale of locales) {
      const localizedPath = getLocalizedRegistryPath(canonicalKey, locale as AppLocale);
      const effective = mergeEffectiveSeo(
        localizedPath,
        locale as AppLocale,
        overrideByKeyLocale.get(`${canonicalKey}:${locale}`) ?? null,
      );
      if (!effective?.indexable) continue;

      const entry: LlmsEntry = {
        type: registryEntry.type,
        locale: locale as AppLocale,
        title: linkTitle(registryEntry.label, locale as AppLocale),
        url: absoluteUrl(localizedPath),
        notes: effective.description,
      };

      // Help is secondary for short LLM context (llmstxt.org "## Optional").
      if (canonicalKey === "static:help") {
        optionalHelp.push(entry);
        continue;
      }

      bySection.get(registryEntry.type)?.push(entry);
    }
  }

  const lines: string[] = [
    "# OSTRATA",
    "",
    "> AI-piloted headless CRM. Custom schemas, Operations chat, Live Views, permissions, and integrations. Built and operated from Paris, France — EU data residency. Available in English and French.",
    "",
    "OSTRATA is a conversational, schema-first CRM: define objects and fields, then create, search, and update records in Operations (Pilot) or via API/MCP.",
    "",
    `- English site: ${absoluteUrl("/")}`,
    `- French site: ${absoluteUrl("/fr")}`,
    `- Sitemap: ${absoluteUrl("/sitemap.xml")}`,
    `- Robots: ${absoluteUrl("/robots.txt")}`,
    "",
  ];

  for (const type of SECTION_ORDER) {
    const entries = bySection.get(type) ?? [];
    if (entries.length === 0) continue;
    lines.push(`## ${SECTION_HEADINGS[type]}`, "");
    for (const entry of entries) {
      lines.push(`- [${entry.title}](${entry.url}): ${entry.notes}`);
    }
    lines.push("");
  }

  lines.push("## Optional", "");
  for (const entry of optionalHelp) {
    lines.push(`- [${entry.title}](${entry.url}): ${entry.notes}`);
  }
  lines.push("");

  lines.push(buildGuideDefinitionAndFaqForLlms());

  return lines.join("\n");
}
