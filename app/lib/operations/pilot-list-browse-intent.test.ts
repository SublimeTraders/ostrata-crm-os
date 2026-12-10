import { describe, expect, it } from "vitest";

import { resolveSearchFilters } from "@/lib/ai/augment-search-filters";
import {
  isIncidentalFilterText,
  isListBrowseIntent,
} from "@/lib/operations/pilot-list-browse-intent";
import { parseMessageForObjectSearch } from "@/lib/operations/pilot-query-intent";
import { inferTextSearchFromUserMessage } from "@/lib/operations/pilot-text-search";
import { makeTestSchemaFromDefaults } from "@/lib/test-fixtures/workspace";

const deals = makeTestSchemaFromDefaults("Deals", "deals");

describe("liste mes deals is a list-all, not a name search", () => {
  it("treats the French chip as browse intent", () => {
    expect(isListBrowseIntent("liste mes deals")).toBe(true);
  });

  it("does not keep 'liste mes' as object-search filter text", () => {
    const parsed = parseMessageForObjectSearch("liste mes deals", [deals]);
    expect(parsed?.objectName).toBe("Deals");
    expect(isIncidentalFilterText(parsed?.filterText ?? "")).toBe(true);
  });

  it("does not infer a name search from the leftover command words", () => {
    expect(inferTextSearchFromUserMessage("liste mes deals", deals)).toBeNull();
    expect(inferTextSearchFromUserMessage("list my deals", deals)).toBeNull();
  });

  it("resolveSearchFilters lists deals with no text_search", () => {
    const filters = resolveSearchFilters(deals, undefined, "liste mes deals", {
      trustStructuredFilters: true,
      schemas: [deals],
    });
    expect(filters.textSearch).toBeUndefined();
    expect(filters.dateRange).toBeUndefined();
    expect(filters.fields).toEqual([]);
  });

  it("drops a model text_search of leftover 'liste mes'", () => {
    const filters = resolveSearchFilters(
      deals,
      { text_search: "liste mes" },
      "liste mes deals",
      { trustStructuredFilters: true, schemas: [deals] },
    );
    expect(filters.textSearch).toBeUndefined();
  });

  it("does not name-search leftover FR object synonyms", () => {
    expect(inferTextSearchFromUserMessage("liste mes affaires", deals)).toBeNull();
    const parsed = parseMessageForObjectSearch("liste mes affaires", [deals]);
    expect(parsed?.objectName).toBe("Deals");
    expect(isIncidentalFilterText(parsed?.filterText ?? "")).toBe(true);
    const filters = resolveSearchFilters(deals, undefined, "liste mes affaires", {
      trustStructuredFilters: true,
      schemas: [deals],
    });
    expect(filters.textSearch).toBeUndefined();
  });

  it("treats 'liste des deals' as list-all", () => {
    const filters = resolveSearchFilters(deals, undefined, "liste des deals", {
      trustStructuredFilters: true,
      schemas: [deals],
    });
    expect(filters.textSearch).toBeUndefined();
  });

  it("still name-searches 'find Acme'", () => {
    expect(inferTextSearchFromUserMessage("find Acme", deals)?.phrases).toEqual([
      "Acme",
    ]);
  });
});
