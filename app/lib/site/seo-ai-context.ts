import type { AppLocale } from "@/i18n/config";
import { defaultLocale } from "@/i18n/config";
import { PILOT_SLASH_COMMANDS } from "@/lib/operations/slash-commands";
import { getHelpSectionContent } from "@/lib/help/search-registry";
import {
  getMarketingPageByPath,
  marketingPageToPlainText,
} from "@/lib/site/pages/get-marketing-page";
import { PRODUCT_POSITIONING_FOR_SEO } from "@/lib/site/product-positioning";
import type { SitePageRegistryEntry } from "@/lib/site/site-page-registry";

function resolveProductRef(ref: string): string | null {
  if (ref.startsWith("/")) {
    const cmdName = ref.slice(1);
    const cmd = PILOT_SLASH_COMMANDS.find((c) => c.name === cmdName);
    if (!cmd) return null;
    return `Slash command /${cmd.name}: ${cmd.description}. Example: ${cmd.example}`;
  }

  const section = getHelpSectionContent(ref);
  if (section) {
    return `Help — ${section.title}\n${section.body.slice(0, 1200)}`;
  }

  return null;
}

export function buildSeoAiPromptContext(input: {
  entry: SitePageRegistryEntry;
  locale?: AppLocale;
  localizedPath?: string;
  current: {
    title: string;
    description: string;
    ogTitle: string;
    ogDescription: string;
  };
}): string {
  const { entry, current } = input;
  const locale = input.locale ?? defaultLocale;
  const pagePath = input.localizedPath ?? entry.path;
  const marketingPage = getMarketingPageByPath(pagePath, locale);
  const productRefs = [
    ...entry.aiContext.productRefs,
    ...(marketingPage?.productRefs ?? []),
  ];

  const uniqueRefs = [...new Set(productRefs)];
  const refBlocks = uniqueRefs
    .map(resolveProductRef)
    .filter((block): block is string => Boolean(block));

  const parts = [
    "## Page",
    `Path: ${pagePath}`,
    `Locale: ${locale}`,
    `Type: ${entry.type}`,
    `Label: ${entry.label}`,
    "",
    "## Registry summary",
    entry.aiContext.summary,
    "",
    "## Current SEO (refine these)",
    `Title: ${current.title}`,
    `Description: ${current.description}`,
    `OG title: ${current.ogTitle}`,
    `OG description: ${current.ogDescription}`,
  ];

  if (marketingPage) {
    parts.push("", "## Page content", marketingPageToPlainText(marketingPage).slice(0, 6000));
  }

  if (refBlocks.length > 0) {
    parts.push("", "## Product references (shipped features only)", ...refBlocks);
  }

  parts.push("", "## Product positioning", PRODUCT_POSITIONING_FOR_SEO);

  return parts.join("\n");
}
