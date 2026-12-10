import { describe, expect, it } from "vitest";

import { buildObjectCsv, buildExportColumnHeaders } from "@/lib/export/build-object-csv";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { ADDRESS_FIELD_TYPE } from "@/lib/workspace/address-field";

const schema: CustomObjectSchemaListItem = {
  id: "schema-1",
  name: "Contacts",
  apiName: "contacts",
  createdBy: "system",
  updatedBy: "system",
  createdAt: null,
  updatedAt: null,
  isDefault: true,
  attachmentsEnabled: false,
  fields: [
    {
      name: "Email",
      apiName: "email",
      type: "email",
      required: false,
      maxLength: 255,
      createdBy: "system",
      updatedBy: "system",
      createdAt: "",
      updatedAt: "",
    },
    {
      name: "Office",
      apiName: "office",
      type: ADDRESS_FIELD_TYPE,
      required: false,
      maxLength: null,
      createdBy: "system",
      updatedBy: "system",
      createdAt: "",
      updatedAt: "",
    },
  ],
};

describe("buildExportColumnHeaders", () => {
  it("includes system fields and flattened address columns", () => {
    const headers = buildExportColumnHeaders(schema);
    expect(headers).toContain("id");
    expect(headers).toContain("email");
    expect(headers).toContain("office__street");
    expect(headers).toContain("office__country");
  });
});

describe("buildObjectCsv", () => {
  it("escapes commas and replaces line breaks when configured", () => {
    const csv = buildObjectCsv({
      schema,
      records: [
        {
          id: "rec-1",
          name: "Ada, Lovelace",
          customData: {
            email: "ada@example.com",
            office__street: "1 Main\nStreet",
          },
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: null,
          createdBy: "user-1",
          updatedBy: null,
        },
      ],
      replaceCarriageReturns: true,
    });

    expect(csv).toContain('"Ada, Lovelace"');
    expect(csv).toContain("1 Main Street");
    expect(csv).not.toContain("\nStreet");
  });

  it("returns header row for empty records", () => {
    const csv = buildObjectCsv({
      schema,
      records: [],
      replaceCarriageReturns: false,
    });
    expect(csv.split("\r\n")[0]).toContain("id,name");
  });
});
