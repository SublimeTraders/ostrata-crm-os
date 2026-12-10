import { describe, expect, it } from "vitest";

import { parseStructuredSearchFilters } from "@/lib/ai/structured-search-filters";
import { resolveSearchFilters } from "@/lib/ai/augment-search-filters";
import {
  inferEmptyFieldFiltersFromUserMessage,
} from "@/lib/operations/pilot-empty-field-intent";
import {
  normalizeEmptyFieldHint,
  parsePilotRecordFilters,
  recordMatchesFieldFilter,
} from "@/lib/operations/pilot-record-filters";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";

const META = {
  createdBy: "system",
  updatedBy: "system",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  maxLength: null,
} as const;

function lookupField(
  name: string,
  apiName: string,
  targetSchemaId: string,
): SchemaFieldDefinition {
  return {
    name,
    apiName,
    type: "lookup",
    required: false,
    lookup: { targetSchemaId, cardinality: "one" },
    ...META,
  };
}

const companiesSchema: CustomObjectSchemaListItem = {
  id: "schema-companies",
  name: "Companies",
  apiName: "companies",
  createdBy: null,
  updatedBy: null,
  createdAt: null,
  updatedAt: null,
  isDefault: true,
  attachmentsEnabled: true,
  fields: [
    { name: "Name", apiName: "name", type: "text_short", required: true, ...META },
  ],
};

const contactsSchema: CustomObjectSchemaListItem = {
  id: "schema-contacts",
  name: "Contacts",
  apiName: "contacts",
  createdBy: null,
  updatedBy: null,
  createdAt: null,
  updatedAt: null,
  isDefault: true,
  attachmentsEnabled: true,
  fields: [
    { name: "First name", apiName: "first_name", type: "text_short", required: true, ...META },
    { name: "Email", apiName: "email", type: "email", required: false, ...META },
    lookupField("Company", "company", companiesSchema.id),
  ],
};

const dealsSchema: CustomObjectSchemaListItem = {
  id: "schema-deals",
  name: "Deals",
  apiName: "deals",
  createdBy: null,
  updatedBy: null,
  createdAt: null,
  updatedAt: null,
  isDefault: true,
  attachmentsEnabled: true,
  fields: [
    { name: "Title", apiName: "title", type: "text_short", required: true, ...META },
    lookupField("Company", "company", companiesSchema.id),
  ],
};

const schemas = [companiesSchema, contactsSchema, dealsSchema];

describe("pilot-empty-field-intent", () => {
  it("normalizes verbose empty-field hints", () => {
    expect(normalizeEmptyFieldHint("companies filled in the company field")).toBe(
      "company",
    );
    expect(normalizeEmptyFieldHint("the company field")).toBe("company");
    expect(normalizeEmptyFieldHint("companies")).toBe("company");
  });

  it("parses contacts without company filled in", () => {
    const parsed = parsePilotRecordFilters(
      contactsSchema,
      "that don't have companies filled in the company field",
      {},
      {
        userMessage:
          "show me contacts that don't have companies filled in the company field",
      },
    );

    expect(parsed.fields).toHaveLength(1);
    expect(parsed.fields[0]).toMatchObject({
      fieldApiName: "company",
      empty: "empty",
    });
    expect(parsed.textSearch).toBeUndefined();
  });

  it("infers is_empty filter from user message when model omits filters", () => {
    const inferred = inferEmptyFieldFiltersFromUserMessage(
      contactsSchema,
      "show me contacts that don't have companies filled in the company field",
    );

    expect(inferred).toEqual([{ field: "company", operator: "is_empty" }]);
  });

  it("strips bogus text_search no company when empty intent is present", () => {
    const parsed = parseStructuredSearchFilters(
      contactsSchema,
      { text_search: "no company" },
      {
        userMessage:
          "show me contacts that don't have companies filled in the company field",
        schemas,
      },
    );

    expect(parsed.fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ fieldApiName: "company", empty: "empty" }),
      ]),
    );
    expect(parsed.textSearch).toBeUndefined();
  });

  it("matches empty lookup fields on records", () => {
    const emptyContact: PilotRecordListItem = {
      id: "c1",
      name: "Orphan",
      customData: {},
      createdAt: null,
      updatedAt: null,
      createdBy: null,
      updatedBy: null,
    };
    const linkedContact: PilotRecordListItem = {
      id: "c2",
      name: "Linked",
      customData: { company: "co-1", company__display: "Acme" },
      createdAt: null,
      updatedAt: null,
      createdBy: null,
      updatedBy: null,
    };

    const filter = {
      fieldApiName: "company",
      fieldLabel: "Company",
      matchValues: [],
      userPhrase: "Company empty",
      empty: "empty" as const,
    };

    expect(
      recordMatchesFieldFilter(emptyContact, filter, { fieldType: "lookup" }),
    ).toBe(true);
    expect(
      recordMatchesFieldFilter(linkedContact, filter, { fieldType: "lookup" }),
    ).toBe(false);
  });

  it("resolves search filters for deals without company via augment path", () => {
    const filters = resolveSearchFilters(
      dealsSchema,
      { text_search: "no company" },
      "list deals with no company filled in",
      { trustStructuredFilters: true, schemas },
    );

    expect(filters.fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ fieldApiName: "company", empty: "empty" }),
      ]),
    );
    expect(filters.textSearch).toBeUndefined();
  });
});
