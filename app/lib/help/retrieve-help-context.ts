import type { AppLocale } from "@/i18n/config";
import { DEFAULT_FREE_SEAT_POOL_SIZE } from "@/lib/billing/free-seat-constants";
import {
  getHelpSectionContentForLocale,
  retrieveHelpSectionsForLocale,
} from "@/lib/help/help-locale";
import { resolvePinnedGuideSectionIds } from "@/lib/help/resolve-guide-query";
import {
  getHelpSectionContent,
  retrieveHelpSectionsForQuery,
} from "@/lib/help/search-registry";

export function retrieveHelpContext(
  query: string,
  limit = 8,
  locale: AppLocale = "en",
  freeSeatPoolSize: number = DEFAULT_FREE_SEAT_POOL_SIZE,
): {
  id: string;
  title: string;
  body: string;
}[] {
  const pinnedIds = resolvePinnedGuideSectionIds(query);
  const pinned = pinnedIds
    .map((id) =>
      locale === "fr"
        ? getHelpSectionContentForLocale(id, locale, freeSeatPoolSize)
        : getHelpSectionContent(id, freeSeatPoolSize),
    )
    .filter((section): section is NonNullable<typeof section> => section !== null);

  const searched =
    locale === "fr"
      ? retrieveHelpSectionsForLocale(query, limit, locale, freeSeatPoolSize)
      : retrieveHelpSectionsForQuery(query, limit, freeSeatPoolSize);

  const merged: { id: string; title: string; body: string }[] = [];
  const seen = new Set<string>();

  for (const section of [...pinned, ...searched]) {
    if (seen.has(section.id)) continue;
    seen.add(section.id);
    merged.push(section);
    if (merged.length >= limit) break;
  }

  return merged;
}
