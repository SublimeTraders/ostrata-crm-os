import type { AppLocale } from "@/i18n/config";
import { getApiDocsGuideSectionsForLocale } from "@/lib/api/v1/docs-content-locale";
import { fillFreeSeatPlaceholders } from "@/lib/billing/free-seat-copy";
import { DEFAULT_FREE_SEAT_POOL_SIZE } from "@/lib/billing/free-seat-constants";
import { getStaticLocalizedPath } from "@/lib/i18n/marketing-slugs";
import { getCrmBasicsSectionsFr } from "@/lib/help/fr/crm-basics-content";
import { getGettingStartedSectionsFr } from "@/lib/help/fr/getting-started-content";
import { getIntegrationsSectionsFr } from "@/lib/help/fr/integrations-content";
import { getGettingStartedSections } from "@/lib/help/operations-content";
import { getOperationsSectionsFr } from "@/lib/help/fr/operations-content";
import { getPersonalSectionsFr } from "@/lib/help/fr/personal-content";
import { getSetupSectionsFr } from "@/lib/help/fr/setup-content";
import { getViewsSectionsFr } from "@/lib/help/fr/views-content";
import {
  buildHelpSearchIndex as buildEnglishHelpSearchIndex,
  getAllHelpSections as getAllEnglishHelpSections,
} from "@/lib/help/search-registry";
import { matchesHelpQuery, scoreHelpQuery } from "@/lib/help/search-utils";
import type { HelpGuideSection, HelpSearchHit } from "@/lib/help/types";

export function fillHelpSectionFreeSeats(
  section: HelpGuideSection,
  locale: AppLocale,
  freeSeatPoolSize: number = DEFAULT_FREE_SEAT_POOL_SIZE,
): HelpGuideSection {
  const fill = (value: string) =>
    fillFreeSeatPlaceholders(value, locale, freeSeatPoolSize);
  return {
    ...section,
    paragraphs: section.paragraphs.map(fill),
    listItems: section.listItems?.map(fill),
    guideBlocks: section.guideBlocks?.map((block) => ({
      ...block,
      title: fill(block.title),
      paragraphs: block.paragraphs?.map(fill),
      listItems: block.listItems?.map(fill),
      tip: block.tip ? fill(block.tip) : undefined,
    })),
  };
}

function mergeSectionsById(
  sections: HelpGuideSection[],
  overrides: HelpGuideSection[],
): HelpGuideSection[] {
  const localizedById = new Map(overrides.map((section) => [section.id, section]));
  return sections.map((section) => localizedById.get(section.id) ?? section);
}

function getFrenchHelpSectionOverrides(): HelpGuideSection[] {
  return [
    ...getGettingStartedSectionsFr(),
    ...getCrmBasicsSectionsFr(),
    ...getOperationsSectionsFr(),
    ...getViewsSectionsFr(),
    ...getSetupSectionsFr(),
    ...getIntegrationsSectionsFr(),
    ...getPersonalSectionsFr(),
  ];
}

export function getHelpPublicPath(locale: AppLocale = "en"): string {
  return getStaticLocalizedPath("help", locale);
}

export function getAllHelpSectionsForLocale(
  locale: AppLocale = "en",
  freeSeatPoolSize: number = DEFAULT_FREE_SEAT_POOL_SIZE,
): HelpGuideSection[] {
  const sections = getAllEnglishHelpSections();
  const localized =
    locale === "fr"
      ? mergeSectionsById(sections, getFrenchHelpSectionOverrides())
      : sections;
  return localized.map((section) =>
    fillHelpSectionFreeSeats(section, locale, freeSeatPoolSize),
  );
}

export function getHelpSectionByIdForLocale(
  id: string,
  locale: AppLocale = "en",
  freeSeatPoolSize: number = DEFAULT_FREE_SEAT_POOL_SIZE,
): HelpGuideSection | undefined {
  return getAllHelpSectionsForLocale(locale, freeSeatPoolSize).find(
    (section) => section.id === id,
  );
}

export function buildHelpSearchIndexForLocale(locale: AppLocale = "en"): HelpSearchHit[] {
  const localizedSectionIds = new Set(
    locale === "fr" ? getFrenchHelpSectionOverrides().map((section) => section.id) : [],
  );
  const apiGuideById =
    locale === "fr"
      ? new Map(
          getApiDocsGuideSectionsForLocale("https://YOUR_APP", "fr").map((section) => [
            section.id,
            section,
          ]),
        )
      : null;

  return buildEnglishHelpSearchIndex().map((hit) => {
    if (locale === "fr" && hit.category === "api" && apiGuideById?.has(hit.id)) {
      const section = apiGuideById.get(hit.id)!;
      const excerpt = section.paragraphs[0] ?? hit.excerpt;
      return {
        ...hit,
        title: section.title,
        keywords: [...section.keywords, section.title, ...section.paragraphs],
        excerpt: excerpt.length > 160 ? `${excerpt.slice(0, 157)}…` : excerpt,
      };
    }

    if (!localizedSectionIds.has(hit.id)) {
      return hit;
    }

    const section = getAllHelpSectionsForLocale(locale).find((entry) => entry.id === hit.id);
    if (!section) {
      return hit;
    }

    const excerpt = section.paragraphs[0] ?? hit.excerpt;
    return {
      ...hit,
      title: section.title,
      keywords: [
        ...section.keywords,
        section.title,
        ...section.paragraphs,
        ...(section.listItems ?? []),
      ],
      excerpt: excerpt.length > 160 ? `${excerpt.slice(0, 157)}…` : excerpt,
    };
  });
}

export function searchHelpIndexForLocale(
  query: string,
  limit = 8,
  locale: AppLocale = "en",
): HelpSearchHit[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return [];

  const includeApi =
    /\b(api|rest|key|endpoint|webhook|curl|authentication|bearer)\b/i.test(query);

  return buildHelpSearchIndexForLocale(locale)
    .filter((hit) => {
      if (hit.category === "api" && !includeApi) {
        return matchesHelpQuery(hit.keywords, normalized);
      }
      return matchesHelpQuery(hit.keywords, normalized);
    })
    .sort((a, b) => scoreHelpQuery(b.keywords, normalized) - scoreHelpQuery(a.keywords, normalized))
    .slice(0, limit);
}

export function getLocalizedGettingStartedSections(locale: AppLocale): HelpGuideSection[] {
  return locale === "fr" ? getGettingStartedSectionsFr() : getGettingStartedSections();
}

export function formatHelpSectionBodyForLocale(
  section: HelpGuideSection,
  locale: AppLocale,
  freeSeatPoolSize: number = DEFAULT_FREE_SEAT_POOL_SIZE,
): string {
  const filled = fillHelpSectionFreeSeats(section, locale, freeSeatPoolSize);
  const parts = [...filled.paragraphs];
  if (filled.listItems?.length) {
    parts.push(filled.listItems.map((item) => `- ${item}`).join("\n"));
  }
  if (filled.guideBlocks?.length) {
    for (const block of filled.guideBlocks) {
      parts.push(`## ${block.title}`);
      if (block.paragraphs?.length) {
        parts.push(...block.paragraphs);
      }
      if (block.listItems?.length) {
        parts.push(block.listItems.map((item) => `- ${item}`).join("\n"));
      }
      if (block.tip) {
        parts.push(locale === "fr" ? `Astuce : ${block.tip}` : `Tip: ${block.tip}`);
      }
    }
  }
  return parts.join("\n\n");
}

export function getHelpSectionContentForLocale(
  id: string,
  locale: AppLocale = "en",
  freeSeatPoolSize: number = DEFAULT_FREE_SEAT_POOL_SIZE,
): { id: string; title: string; body: string } | null {
  const section = getHelpSectionByIdForLocale(id, locale, freeSeatPoolSize);
  if (!section) return null;
  return {
    id: section.id,
    title: section.title,
    body: formatHelpSectionBodyForLocale(section, locale, freeSeatPoolSize),
  };
}

export function retrieveHelpSectionsForLocale(
  query: string,
  limit = 8,
  locale: AppLocale = "en",
  freeSeatPoolSize: number = DEFAULT_FREE_SEAT_POOL_SIZE,
): { id: string; title: string; body: string }[] {
  const normalized = query.trim();
  if (!normalized) return [];

  const hits = searchHelpIndexForLocale(normalized, limit, locale);
  const sections: { id: string; title: string; body: string }[] = [];

  for (const hit of hits) {
    if (hit.external) {
      sections.push({
        id: hit.id,
        title: hit.title,
        body: hit.excerpt,
      });
      continue;
    }

    const content = getHelpSectionContentForLocale(hit.id, locale, freeSeatPoolSize);
    if (content) {
      sections.push(content);
    }
  }

  return sections;
}
