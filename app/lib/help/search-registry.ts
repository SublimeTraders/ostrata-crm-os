import {
  API_DOCS_PUBLIC_PATH,
  getApiDocsGuideSections,
  getDocumentedEndpoints,
} from "@/lib/api/v1/docs-content";
import { fillFreeSeatPlaceholders } from "@/lib/billing/free-seat-copy";
import { DEFAULT_FREE_SEAT_POOL_SIZE } from "@/lib/billing/free-seat-constants";
import { HELP_PUBLIC_PATH } from "@/lib/help/constants";
import { getCrmBasicsSections } from "@/lib/help/crm-basics-content";
import { getGettingStartedSections, getOperationsSections } from "@/lib/help/operations-content";
import { getIntegrationsSections } from "@/lib/help/integrations-content";
import { getPersonalSections } from "@/lib/help/personal-content";
import { getSetupSections } from "@/lib/help/setup-content";
import { matchesHelpQuery, scoreHelpQuery } from "@/lib/help/search-utils";
import type { HelpGuideSection, HelpNavGroup, HelpSearchHit } from "@/lib/help/types";
import { getViewsSections } from "@/lib/help/views-content";

function fillSection(
  section: HelpGuideSection,
  freeSeatPoolSize: number,
): HelpGuideSection {
  const fill = (value: string) =>
    fillFreeSeatPlaceholders(value, "en", freeSeatPoolSize);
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

function sectionExcerpt(section: HelpGuideSection): string {
  const first = section.paragraphs[0] ?? "";
  return first.length > 160 ? `${first.slice(0, 157)}…` : first;
}

function sectionBody(
  section: HelpGuideSection,
  freeSeatPoolSize: number = DEFAULT_FREE_SEAT_POOL_SIZE,
): string {
  const filled = fillSection(section, freeSeatPoolSize);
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
        parts.push(`Tip: ${block.tip}`);
      }
    }
  }
  return parts.join("\n\n");
}

export function getAllHelpSections(): HelpGuideSection[] {
  return [
    ...getGettingStartedSections(),
    ...getCrmBasicsSections(),
    ...getOperationsSections(),
    ...getViewsSections(),
    ...getSetupSections(),
    ...getIntegrationsSections(),
    ...getPersonalSections(),
  ];
}

export function getHelpSectionById(id: string): HelpGuideSection | undefined {
  return getAllHelpSections().find((section) => section.id === id);
}

export function getHelpSectionContent(
  id: string,
  freeSeatPoolSize: number = DEFAULT_FREE_SEAT_POOL_SIZE,
): { id: string; title: string; body: string } | null {
  const section = getHelpSectionById(id);
  if (!section) return null;
  return {
    id: section.id,
    title: section.title,
    body: sectionBody(section, freeSeatPoolSize),
  };
}

export function getHelpSectionExcerpt(id: string): {
  title: string;
  paragraphs: string[];
  href: string;
} | null {
  const section = getHelpSectionById(id);
  if (!section) return null;
  return {
    title: section.title,
    paragraphs: section.paragraphs.slice(0, 2),
    href: `${HELP_PUBLIC_PATH}#${section.id}`,
  };
}

export function buildHelpNav(): HelpNavGroup[] {
  const groups: HelpNavGroup[] = [
    {
      title: "Getting started",
      items: getGettingStartedSections().map((s) => ({
        id: s.id,
        label: s.title,
        keywords: s.keywords,
      })),
    },
    {
      title: "CRM basics",
      items: getCrmBasicsSections().map((s) => ({
        id: s.id,
        label: s.title,
        keywords: s.keywords,
      })),
    },
    {
      title: "Operations",
      items: getOperationsSections().map((s) => ({
        id: s.id,
        label: s.title,
        keywords: s.keywords,
      })),
    },
    {
      title: "Live views",
      items: getViewsSections().map((s) => ({
        id: s.id,
        label: s.title,
        keywords: s.keywords,
      })),
    },
    {
      title: "Setup",
      items: getSetupSections().map((s) => ({
        id: s.id,
        label: s.title,
        keywords: s.keywords,
      })),
    },
    {
      title: "Integrations",
      items: getIntegrationsSections().map((s) => ({
        id: s.id,
        label: s.title,
        keywords: s.keywords,
      })),
    },
    {
      title: "Personal space",
      items: getPersonalSections().map((s) => ({
        id: s.id,
        label: s.title,
        keywords: s.keywords,
      })),
    },
  ];

  const apiGuide = getApiDocsGuideSections("https://YOUR_APP");
  groups.push({
    title: "REST API",
    items: apiGuide.map((section) => ({
      id: section.id,
      label: section.title,
      keywords: section.keywords,
      href: `${API_DOCS_PUBLIC_PATH}#${section.id}`,
      external: true,
    })),
  });

  const apiEndpointItems = getDocumentedEndpoints().map((entry) => ({
    id: entry.docId,
    label: `${entry.method} ${entry.path.replace("/api/v1", "")}`,
    keywords: [entry.method, entry.path, entry.summary, entry.permission, entry.description],
    href: `${API_DOCS_PUBLIC_PATH}#${entry.docId}`,
    external: true,
  }));

  groups.push({
    title: "API endpoints",
    items: apiEndpointItems,
  });

  return groups;
}

function categoryForSectionId(id: string): HelpSearchHit["category"] {
  if (id.startsWith("crm-")) return "getting-started";
  if (id.startsWith("views-")) return "views";
  if (id.startsWith("setup-")) return "setup";
  if (id.startsWith("integrations-")) return "integrations";
  if (id.startsWith("personal-")) return "personal";
  if (id.startsWith("operations-") || id === "getting-started") return "operations";
  return "getting-started";
}

function sectionSearchKeywords(section: HelpGuideSection): string[] {
  const blockTerms =
    section.guideBlocks?.flatMap((block) => [
      block.title,
      ...(block.paragraphs ?? []),
      ...(block.listItems ?? []),
      ...(block.tip ? [block.tip] : []),
    ]) ?? [];

  return [
    ...section.keywords,
    section.title,
    ...section.paragraphs,
    ...(section.listItems ?? []),
    ...blockTerms,
  ];
}

export function buildHelpSearchIndex(): HelpSearchHit[] {
  const hits: HelpSearchHit[] = getAllHelpSections().map((section) => ({
    id: section.id,
    title: section.title,
    category: categoryForSectionId(section.id),
    keywords: sectionSearchKeywords(section),
    excerpt: sectionExcerpt(section),
    href: `${HELP_PUBLIC_PATH}#${section.id}`,
  }));

  const apiGuide = getApiDocsGuideSections("https://YOUR_APP");
  for (const section of apiGuide) {
    hits.push({
      id: section.id,
      title: section.title,
      category: "api",
      keywords: [...section.keywords, section.title, ...section.paragraphs],
      excerpt: section.paragraphs[0] ?? "",
      href: `${API_DOCS_PUBLIC_PATH}#${section.id}`,
      external: true,
    });
  }

  for (const entry of getDocumentedEndpoints()) {
    hits.push({
      id: entry.docId,
      title: `${entry.method} ${entry.path.replace("/api/v1", "")}`,
      category: "api",
      keywords: [entry.method, entry.path, entry.summary, entry.permission, entry.description],
      excerpt: entry.description,
      href: `${API_DOCS_PUBLIC_PATH}#${entry.docId}`,
      external: true,
    });
  }

  return hits;
}

export function searchHelpIndex(query: string, limit = 8): HelpSearchHit[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return [];

  const includeApi =
    /\b(api|rest|key|endpoint|webhook|curl|authentication|bearer)\b/i.test(query);

  return buildHelpSearchIndex()
    .filter((hit) => {
      if (hit.category === "api" && !includeApi) {
        return matchesHelpQuery(hit.keywords, normalized);
      }
      return matchesHelpQuery(hit.keywords, normalized);
    })
    .sort((a, b) => scoreHelpQuery(b.keywords, normalized) - scoreHelpQuery(a.keywords, normalized))
    .slice(0, limit);
}

function rankHelpHitsByScore(query: string, limit: number): HelpSearchHit[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return [];

  return buildHelpSearchIndex()
    .map((hit) => ({ hit, score: scoreHelpQuery(hit.keywords, normalized) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ hit }) => hit);
}

export function retrieveHelpSectionsForQuery(
  query: string,
  limit = 8,
  freeSeatPoolSize: number = DEFAULT_FREE_SEAT_POOL_SIZE,
): { id: string; title: string; body: string }[] {
  const normalized = query.trim();
  if (!normalized) return [];

  let hits = searchHelpIndex(normalized, limit * 2);
  if (hits.length === 0) {
    hits = rankHelpHitsByScore(normalized, limit);
  }

  hits = [...hits].sort(
    (a, b) => scoreHelpQuery(b.keywords, normalized) - scoreHelpQuery(a.keywords, normalized),
  ).slice(0, limit);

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

    const section = getHelpSectionById(hit.id);
    if (section) {
      sections.push({
        id: section.id,
        title: section.title,
        body: sectionBody(section, freeSeatPoolSize),
      });
    }
  }

  return sections;
}

export { filterHelpNavGroups } from "@/lib/help/search-utils";
