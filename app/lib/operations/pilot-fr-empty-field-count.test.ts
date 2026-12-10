import { describe, expect, it } from "vitest";

import { resolveSearchFilters } from "@/lib/ai/augment-search-filters";
import { inferEmptyFieldFiltersFromUserMessage } from "@/lib/operations/pilot-empty-field-intent";
import { hasEmptyFieldIntent } from "@/lib/operations/pilot-record-filters";
import { makeTestSchemaFromDefaults } from "@/lib/test-fixtures/workspace";

const contacts = makeTestSchemaFromDefaults("Contacts");

describe("FR filtered count empty-field intent", () => {
  const msg = "j'ai combien de contacts qui n'ont pas de contact source?";

  it("detects French n'ont pas empty-field intent", () => {
    expect(hasEmptyFieldIntent(msg)).toBe(true);
    expect(hasEmptyFieldIntent("contacts sans email")).toBe(true);
    expect(hasEmptyFieldIntent("contacts pour lesquels il manque une source")).toBe(
      true,
    );
    expect(hasEmptyFieldIntent("combien de contacts?")).toBe(false);
  });

  it("infers contact_source is_empty from FR combien question", () => {
    const inferred = inferEmptyFieldFiltersFromUserMessage(contacts, msg);
    expect(inferred).toEqual([
      { field: "contact_source", operator: "is_empty" },
    ]);
  });

  it("resolveSearchFilters applies is_empty on structured count path", () => {
    const filters = resolveSearchFilters(contacts, undefined, msg, {
      trustStructuredFilters: true,
      schemas: [contacts],
    });
    expect(filters.fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          fieldApiName: "contact_source",
          empty: "empty",
        }),
      ]),
    );
  });
});
