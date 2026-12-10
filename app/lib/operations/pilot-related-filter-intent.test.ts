import { describe, expect, it } from "vitest";

import { parseStructuredSearchFilters } from "@/lib/ai/structured-search-filters";
import {
  augmentStructuredSearchWithRelatedFilters,
  inferRelatedFieldFiltersFromUserMessage,
  relocateMisplacedRelatedFieldFilters,
} from "@/lib/operations/pilot-related-filter-intent";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { COUNTRY_FIELD_TYPE } from "@/lib/workspace/country-field";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";
import {
  SELECT_FIELD_TYPE,
  selectOptionFromLabel,
} from "@/lib/workspace/select-field";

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
    {
      name: "Industry",
      apiName: "industry",
      type: SELECT_FIELD_TYPE,
      required: false,
      selectOptions: [
        selectOptionFromLabel("Healthcare & Life Sciences", "healthcare_life_sciences"),
      ],
      ...META,
    },
    { name: "Employee count", apiName: "employee_count", type: "number", required: false, ...META },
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
    lookupField("Company", "company", companiesSchema.id),
    { name: "Country", apiName: "country", type: COUNTRY_FIELD_TYPE, required: false, ...META },
  ],
};

const schemas = [companiesSchema, contactsSchema];

describe("pilot-related-filter-intent", () => {
  it("infers upstream related filter from healthcare contacts query", () => {
    const inferred = inferRelatedFieldFiltersFromUserMessage(
      contactsSchema,
      "show me contacts that are associated with companies in the healthcare & lifesciences sector",
      schemas,
    );

    expect(inferred).toHaveLength(1);
    expect(inferred[0]).toMatchObject({
      related_object: "Companies",
      via: ["company"],
      field_filters: [
        expect.objectContaining({
          field: "industry",
        }),
      ],
    });
  });

  it("relocates industry field_filters from contacts to companies", () => {
    const relocated = relocateMisplacedRelatedFieldFilters(
      contactsSchema,
      {
        field_filters: [
          { field: "industry", value: "Healthcare & Life Sciences" },
        ],
      },
      schemas,
    );

    expect(relocated.structured?.field_filters).toBeUndefined();
    expect(relocated.relocated[0]).toMatchObject({
      related_object: "Companies",
      via: ["company"],
    });
  });

  it("augments structured search when model omits related_filters", () => {
    const parsed = parseStructuredSearchFilters(
      contactsSchema,
      {},
      {
        userMessage:
          "show me contacts that are associated with companies in the healthcare & lifesciences sector",
        schemas,
      },
    );

    expect(parsed.relatedFieldFilters).toHaveLength(1);
    expect(parsed.relatedFieldFilters?.[0]?.requiresFieldCriteria).toBe(true);
    expect(parsed.textSearch).toBeUndefined();
  });

  it("infers downstream filter for companies with contacts in France", () => {
    const inferred = inferRelatedFieldFiltersFromUserMessage(
      companiesSchema,
      "show companies that have contacts based in France",
      schemas,
    );

    expect(inferred).toHaveLength(1);
    expect(inferred[0]).toMatchObject({
      related_object: "Contacts",
      field_filters: [expect.objectContaining({ field: "country" })],
    });
  });

  it("augments via augmentStructuredSearchWithRelatedFilters helper", () => {
    const augmented = augmentStructuredSearchWithRelatedFilters(
      contactsSchema,
      undefined,
      "contacts associated with companies in healthcare & life sciences",
      schemas,
    );

    expect(augmented?.related_filters).toHaveLength(1);
    expect(augmented?.related_filters?.[0]?.related_object).toBe("Companies");
  });
});
