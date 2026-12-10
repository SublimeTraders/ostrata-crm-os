import { describe, it, expect } from "vitest";

import { fieldFiltersFromStructured } from "./structured-search-filters";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { StructuredSearchFilters } from "./structured-search-filters";

describe("fieldFiltersFromStructured - date field operators", () => {
  const schema: CustomObjectSchemaListItem = {
    id: "schema-1",
    name: "Tasks",
    apiName: "tasks",
    fields: [
      {
        name: "Due Date",
        apiName: "due_date",
        type: "date",
        required: false,
        maxLength: null,
        createdBy: "system",
        updatedBy: "system",
        createdAt: "2024-01-01T00:00:00.000Z",
        updatedAt: "2024-01-01T00:00:00.000Z",
      },
    ],
    createdBy: null,
    updatedBy: null,
    createdAt: null,
    updatedAt: null,
    isDefault: false,
    attachmentsEnabled: true,
  };

  it("preserves lt operator for date fields", () => {
    const structured: StructuredSearchFilters = {
      field_filters: [
        {
          field: "due_date",
          operator: "lt",
          value: "2026-09-01",
        },
      ],
    };

    const result = fieldFiltersFromStructured(schema, structured);

    expect(result.fields).toHaveLength(1);
    expect(result.fields[0]).toMatchObject({
      fieldApiName: "due_date",
      dateOp: "lt",
      dateValue: "2026-09-01",
    });
  });

  it("preserves gt operator for date fields", () => {
    const structured: StructuredSearchFilters = {
      field_filters: [
        {
          field: "due_date",
          operator: "gt",
          value: "2026-08-01",
        },
      ],
    };

    const result = fieldFiltersFromStructured(schema, structured);

    expect(result.fields).toHaveLength(1);
    expect(result.fields[0]).toMatchObject({
      fieldApiName: "due_date",
      dateOp: "gt",
      dateValue: "2026-08-01",
    });
  });

  it("preserves lte operator for date fields", () => {
    const structured: StructuredSearchFilters = {
      field_filters: [
        {
          field: "due_date",
          operator: "lte",
          value: "2026-09-01",
        },
      ],
    };

    const result = fieldFiltersFromStructured(schema, structured);

    expect(result.fields).toHaveLength(1);
    expect(result.fields[0]).toMatchObject({
      fieldApiName: "due_date",
      dateOp: "lte",
      dateValue: "2026-09-01",
    });
  });

  it("preserves gte operator for date fields", () => {
    const structured: StructuredSearchFilters = {
      field_filters: [
        {
          field: "due_date",
          operator: "gte",
          value: "2026-08-01",
        },
      ],
    };

    const result = fieldFiltersFromStructured(schema, structured);

    expect(result.fields).toHaveLength(1);
    expect(result.fields[0]).toMatchObject({
      fieldApiName: "due_date",
      dateOp: "gte",
      dateValue: "2026-08-01",
    });
  });

  it("defaults to eq operator for date fields when no operator specified", () => {
    const structured: StructuredSearchFilters = {
      field_filters: [
        {
          field: "due_date",
          value: "2026-08-05",
        },
      ],
    };

    const result = fieldFiltersFromStructured(schema, structured);

    expect(result.fields).toHaveLength(1);
    expect(result.fields[0]).toMatchObject({
      fieldApiName: "due_date",
      dateOp: "eq",
      dateValue: "2026-08-05",
    });
  });
});
