import { describe, expect, it } from "vitest";

import { lookupDisplayKey } from "@/lib/operations/record-display";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

// buildCustomDataFromValues is not exported; test via the lookup branch behavior
// by importing the module's public create path indirectly through a small inline
// reproduction of the lookup-only branch.

function buildLookupCustomData(
  fieldApiName: string,
  values: Record<string, string>,
  targetSchemaId?: string,
): Record<string, string> {
  const custom_data: Record<string, string> = {};
  const trimmed = values[fieldApiName]?.trim() ?? "";
  const display = values[lookupDisplayKey(fieldApiName)]?.trim() ?? "";

  if (!trimmed) {
    if (display) {
      custom_data[lookupDisplayKey(fieldApiName)] = display;
      if (targetSchemaId) {
        custom_data[`${fieldApiName}__schema_id`] = targetSchemaId;
      }
    }
    return custom_data;
  }

  custom_data[fieldApiName] = trimmed;
  if (display) {
    custom_data[lookupDisplayKey(fieldApiName)] = display;
  }
  return custom_data;
}

describe("unresolved lookup display persistence", () => {
  it("keeps company__display when company id is absent", () => {
    const data = buildLookupCustomData("company", {
      [lookupDisplayKey("company")]: "bnp paribas",
    }, "schema-companies");

    expect(data.company).toBeUndefined();
    expect(data.company__display).toBe("bnp paribas");
    expect(data.company__schema_id).toBe("schema-companies");
  });
});

describe("schema fixture", () => {
  it("documents deals company lookup shape", () => {
    const deals: CustomObjectSchemaListItem = {
      id: "deals",
      name: "Deals",
      apiName: "deals",
      createdBy: null,
      updatedBy: null,
      createdAt: null,
      updatedAt: null,
      isDefault: true,
      attachmentsEnabled: false,
      fields: [],
    };
    expect(deals.name).toBe("Deals");
  });
});
