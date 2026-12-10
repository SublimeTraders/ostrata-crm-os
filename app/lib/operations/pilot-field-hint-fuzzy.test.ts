import { describe, expect, it } from "vitest";

import { resolveSearchFilters } from "@/lib/ai/augment-search-filters";
import { findSchemaField } from "@/lib/operations/pilot-record-filters";
import { makeTestSchemaFromDefaults } from "@/lib/test-fixtures/workspace";

const contacts = makeTestSchemaFromDefaults("Contacts");

describe("field hint fuzzy matching", () => {
  it("does not treat short FR tokens as schema fields via substring", () => {
    // "est" ⊂ "lifecyclestage", "ce" ⊂ "contactsource" — must not fuzzy-match
    expect(findSchemaField(contacts, "est")).toBeUndefined();
    expect(findSchemaField(contacts, "ce")).toBeUndefined();
    // Real stems still resolve
    expect(findSchemaField(contacts, "stage")?.apiName).toBe("lifecycle_stage");
    expect(findSchemaField(contacts, "source")?.apiName).toBe("contact_source");
  });

  it("does not invent lifecycle_stage filters from FR questions", () => {
    const filters = resolveSearchFilters(
      contacts,
      undefined,
      "est ce que j'ai des infos pour Julien?",
      { trustStructuredFilters: true, schemas: [contacts] },
    );
    expect(filters.fields.map((f) => f.fieldApiName)).not.toContain("lifecycle_stage");
    expect(filters.fields.map((f) => f.fieldApiName)).not.toContain("contact_source");
  });

  it("infers text_search Julien from FR infos-pour phrasing (structured path)", () => {
    const filters = resolveSearchFilters(
      contacts,
      undefined,
      "est ce que j'ai des infos pour Julien?",
      { trustStructuredFilters: true, schemas: [contacts] },
    );
    expect(filters.textSearch?.phrases).toEqual(["Julien"]);
  });
});