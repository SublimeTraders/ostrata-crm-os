import { describe, expect, it } from "vitest";

import { parsePilotRecordFilters } from "@/lib/operations/pilot-record-filters";
import {
  makeTestCustomObjectSchema,
  makeTestSchemaField,
} from "@/lib/test-fixtures/workspace";

const dealsSchema = makeTestCustomObjectSchema({
  id: "deals-1",
  name: "Deals",
  apiName: "deals",
  attachmentsEnabled: true,
  fields: [makeTestSchemaField({ name: "Amount", apiName: "amount", type: "currency" })],
});

describe("French amount filters", () => {
  it("parses 'à plus de 1000 €' as amount gt 1000", () => {
    const filters = parsePilotRecordFilters(dealsSchema, "à plus de 1000 €", {});
    expect(filters.fields).toEqual([
      expect.objectContaining({
        fieldApiName: "amount",
        numericOp: "gt",
        numericValue: 1000,
      }),
    ]);
  });

  it("parses English 'over 1000' as amount gt 1000", () => {
    const filters = parsePilotRecordFilters(dealsSchema, "over 1000", {});
    expect(filters.fields[0]).toMatchObject({
      fieldApiName: "amount",
      numericOp: "gt",
      numericValue: 1000,
    });
  });
});
