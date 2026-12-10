import { describe, it, expect } from "vitest";

import { serializeApiField } from "./api-permissions";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";

describe("serializeApiField", () => {
  it("includes select options when present", () => {
    const field: SchemaFieldDefinition = {
      name: "Status",
      apiName: "status",
      type: "select",
      required: false,
      maxLength: null,
      createdBy: "system",
      updatedBy: "system",
      createdAt: "2024-01-01T00:00:00.000Z",
      updatedAt: "2024-01-01T00:00:00.000Z",
      selectOptions: [
        { name: "Open", apiName: "open" },
        { name: "Closed", apiName: "closed" },
      ],
    };

    const result = serializeApiField(field);

    expect(result).toEqual({
      apiName: "status",
      name: "Status",
      type: "select",
      required: false,
      options: [
        { name: "Open", apiName: "open" },
        { name: "Closed", apiName: "closed" },
      ],
    });
  });

  it("includes lookup configuration when present", () => {
    const field: SchemaFieldDefinition = {
      name: "Account",
      apiName: "account_id",
      type: "lookup",
      required: false,
      maxLength: null,
      createdBy: "system",
      updatedBy: "system",
      createdAt: "2024-01-01T00:00:00.000Z",
      updatedAt: "2024-01-01T00:00:00.000Z",
      lookup: {
        targetSchemaId: "schema-companies",
        cardinality: "one",
      },
    };

    const result = serializeApiField(field);

    expect(result).toEqual({
      apiName: "account_id",
      name: "Account",
      type: "lookup",
      required: false,
      lookup: {
        targetSchemaId: "schema-companies",
      },
    });
  });

  it("omits options and lookup when not present", () => {
    const field: SchemaFieldDefinition = {
      name: "Name",
      apiName: "name",
      type: "text",
      required: true,
      maxLength: null,
      createdBy: "system",
      updatedBy: "system",
      createdAt: "2024-01-01T00:00:00.000Z",
      updatedAt: "2024-01-01T00:00:00.000Z",
    };

    const result = serializeApiField(field);

    expect(result).toEqual({
      apiName: "name",
      name: "Name",
      type: "text",
      required: true,
    });
  });
});
