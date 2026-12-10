import { describe, expect, it } from "vitest";

import {
  mergeLookupValuesForLinkSync,
  syncLookupLinksForRecord,
} from "@/lib/workspace/object-links";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";

function lookupField(apiName: string, targetSchemaId: string): SchemaFieldDefinition {
  return {
    name: apiName,
    apiName,
    type: "lookup",
    required: false,
    maxLength: null,
    createdBy: "system",
    updatedBy: "system",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    lookup: { targetSchemaId, cardinality: "one" },
  };
}

function textField(apiName: string): SchemaFieldDefinition {
  return {
    name: apiName,
    apiName,
    type: "text_short",
    required: false,
    maxLength: 255,
    createdBy: "system",
    updatedBy: "system",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

const dealSchema = {
  id: "schema-deals",
  name: "Deals",
  apiName: "deals",
  fields: [
    textField("name"),
    lookupField("company", "schema-companies"),
    lookupField("machine", "schema-machines"),
  ],
} as CustomObjectSchemaListItem;

describe("mergeLookupValuesForLinkSync", () => {
  it("fills omitted lookups from existing custom_data on sparse PATCH", () => {
    const merged = mergeLookupValuesForLinkSync(
      dealSchema,
      { name: "Renamed deal", stage: "negotiation" },
      {
        company: "company-1",
        machine: "machine-1",
        company__display: "Acme",
        machine__display: "CNC-1",
      },
    );

    expect(merged.company).toBe("company-1");
    expect(merged.machine).toBe("machine-1");
    expect(merged.name).toBe("Renamed deal");
  });

  it("lets an explicit empty string clear a lookup", () => {
    const merged = mergeLookupValuesForLinkSync(
      dealSchema,
      { company: "" },
      { company: "company-1", machine: "machine-1" },
    );

    expect(merged.company).toBe("");
    expect(merged.machine).toBe("machine-1");
  });

  it("lets an explicit new id replace a lookup", () => {
    const merged = mergeLookupValuesForLinkSync(
      dealSchema,
      { company: "company-2" },
      { company: "company-1", machine: "machine-1" },
    );

    expect(merged.company).toBe("company-2");
    expect(merged.machine).toBe("machine-1");
  });
});

describe("syncLookupLinksForRecord with sparse values", () => {
  it("without merge, a partial patch would delete every omitted lookup link", async () => {
    const deleted: Array<{ relationship_type: string }> = [];
    const inserted: Array<{ relationship_type: string; to_record_id: string }> = [];

    const supabase = {
      from: (table: string) => {
        if (table === "custom_records") {
          return {
            select: () => ({
              eq: () => ({
                in: async () => ({
                  data: [
                    { id: "company-1", schema_id: "schema-companies" },
                    { id: "machine-1", schema_id: "schema-machines" },
                  ],
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === "object_links") {
          return {
            delete: () => ({
              eq: (_c1: string, _v1: unknown) => ({
                eq: (_c2: string, _v2: unknown) => ({
                  eq: async (_c3: string, relationshipType: string) => {
                    deleted.push({ relationship_type: relationshipType });
                    return { error: null };
                  },
                }),
              }),
            }),
            insert: async (row: {
              relationship_type: string;
              to_record_id: string;
            }) => {
              inserted.push(row);
              return { error: null };
            },
          };
        }
        throw new Error(`Unexpected table ${table}`);
      },
    };

    // Bug reproduction: patch with only a non-lookup field.
    await syncLookupLinksForRecord(supabase as never, {
      organizationId: "org-1",
      fromRecordId: "deal-1",
      schema: dealSchema,
      values: { name: "Renamed" },
    });

    expect(deleted.map((row) => row.relationship_type).sort()).toEqual([
      "company",
      "machine",
    ]);
    expect(inserted).toEqual([]);

    deleted.length = 0;
    inserted.length = 0;

    // Fixed path: merge before sync.
    const values = mergeLookupValuesForLinkSync(
      dealSchema,
      { name: "Renamed" },
      { company: "company-1", machine: "machine-1" },
    );

    await syncLookupLinksForRecord(supabase as never, {
      organizationId: "org-1",
      fromRecordId: "deal-1",
      schema: dealSchema,
      values,
    });

    expect(deleted.map((row) => row.relationship_type).sort()).toEqual([
      "company",
      "machine",
    ]);
    expect(inserted).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          relationship_type: "company",
          to_record_id: "company-1",
        }),
        expect.objectContaining({
          relationship_type: "machine",
          to_record_id: "machine-1",
        }),
      ]),
    );
  });
});
