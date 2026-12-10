import { describe, expect, it } from "vitest";

import { serializeSchemaFieldsForMeta } from "@/lib/operations/record-display";
import { buildRecordSearchHaystack } from "@/lib/operations/pilot-text-search";
import { makeTestPilotRecordListItem } from "@/lib/test-fixtures/workspace";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import {
  canHideFieldFromLayout,
  filterFieldsForLayoutDisplay,
  filterSchemaFieldsForLayoutDisplay,
  isFieldHiddenFromLayout,
  parseHiddenFromLayoutFromRecord,
} from "@/lib/workspace/layout-field-visibility";
import { parseSchemaDefinition } from "@/lib/workspace/schema-definition";
import { serializeSchemaField } from "@/lib/workspace/schema-field-builders";

const META = {
  maxLength: 255,
  createdBy: "user-1",
  updatedBy: "user-1",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

function buildSchema(
  fields: CustomObjectSchemaListItem["fields"],
): CustomObjectSchemaListItem {
  return {
    id: "schema-1",
    name: "Widgets",
    apiName: "widgets",
    isDefault: false,
    attachmentsEnabled: false,
    fields,
    createdBy: "user-1",
    updatedBy: "user-1",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

describe("layout-field-visibility", () => {
  it("parses and serializes hidden_from_layout for optional fields", () => {
    const parsed = parseSchemaDefinition([
      {
        name: "Notes",
        api_name: "notes",
        type: "text_short",
        hidden_from_layout: true,
        ...META,
      },
    ]);

    expect(parsed[0]?.hiddenFromLayout).toBe(true);
    expect(serializeSchemaField(parsed[0]!)).toMatchObject({
      hidden_from_layout: true,
    });
  });

  it("normalizes hidden_from_layout on required fields during parse", () => {
    const parsed = parseSchemaDefinition([
      {
        name: "Name",
        api_name: "name",
        type: "text_short",
        required: true,
        hidden_from_layout: true,
        ...META,
      },
    ]);

    expect(parsed[0]?.required).toBe(true);
    expect(parsed[0]?.hiddenFromLayout).toBeUndefined();
    expect(parseHiddenFromLayoutFromRecord({ hidden_from_layout: true }, true)).toBe(false);
  });

  it("blocks hiding required fields via helpers", () => {
    expect(canHideFieldFromLayout({ required: true })).toBe(false);
    expect(isFieldHiddenFromLayout({ required: true, hiddenFromLayout: true })).toBe(false);
  });

  it("filters layout display fields but keeps search haystack complete", () => {
    const schema = buildSchema([
      { name: "Name", apiName: "name", type: "text_short", required: true, ...META },
      {
        name: "Secret",
        apiName: "secret_code",
        type: "text_short",
        hiddenFromLayout: true,
        ...META,
      },
    ]);

    const metaFields = serializeSchemaFieldsForMeta(schema);
    expect(metaFields.map((field) => field.apiName)).toEqual(["name"]);

    const filtered = filterFieldsForLayoutDisplay(
      [
        { apiName: "name", name: "Name", type: "text_short" },
        { apiName: "secret_code", name: "Secret", type: "text_short" },
      ],
      schema.fields,
    );
    expect(filtered.map((field) => field.apiName)).toEqual(["name"]);
    expect(filterSchemaFieldsForLayoutDisplay(schema.fields).map((field) => field.apiName)).toEqual([
      "name",
    ]);

    const record = makeTestPilotRecordListItem({
      id: "rec-1",
      name: "Widget A",
      customData: { secret_code: "hunter2" },
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });

    const haystack = buildRecordSearchHaystack(schema, record);
    expect(haystack).toContain("hunter2");
  });
});
