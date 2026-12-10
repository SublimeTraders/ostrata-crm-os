import { describe, expect, it } from "vitest";
import { fieldFiltersFromStructured } from "@/lib/ai/structured-search-filters";
import { resolveSearchFilters } from "@/lib/ai/augment-search-filters";
import { applyFieldFilters, buildDateFieldFilter, buildFieldFilter } from "@/lib/operations/pilot-record-filters";
import { formatIsoDateLocal } from "@/lib/dates/format-iso-date";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";

const schema = {
  id: "schema-tasks",
  orgId: "org-1",
  name: "Taches",
  apiName: "tasks",
  fields: [
    { name: "Title", apiName: "title", type: "text_short", required: true, maxLength: 120, createdBy: "system", updatedBy: "system", createdAt: "", updatedAt: "" },
    { name: "Due date", apiName: "due_date", type: "datetime", required: false, maxLength: null, createdBy: "system", updatedBy: "system", createdAt: "", updatedAt: "" },
    {
      name: "Status",
      apiName: "status",
      type: "select",
      required: false,
      maxLength: null,
      createdBy: "system",
      updatedBy: "system",
      createdAt: "",
      updatedAt: "",
      selectOptions: [
        { label: "Open", apiName: "open" },
        { label: "In Progress", apiName: "in_progress" },
        { label: "Done", apiName: "done" },
      ],
    },
  ],
  createdAt: "",
  updatedAt: "",
} as CustomObjectSchemaListItem;

function record(id: string, customData: Record<string, unknown>): PilotRecordListItem {
  return {
    id,
    name: id,
    customData,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    createdBy: null,
    updatedBy: null,
  };
}

const rows = [
  record("Test 3", { due_date: "2026-11-27T10:08:00", status: "open" }),
  record("Test 2", { due_date: "2026-11-30T10:08:00", status: "open" }),
  record("Test 1", { due_date: "2026-12-01T10:07:00", status: "open" }),
  record("Appeler", { due_date: "2026-09-18T15:00:00", status: null }),
  record("notif", { due_date: "2026-09-14T17:21:00", status: "open" }),
];

describe("find_overdue_tasks filter repro", () => {
  const today = "2026-12-02";

  it("structured filters match ACME overdue open tasks", () => {
    const structured = {
      field_filters: [
        { field: "due_date", operator: "lt" as const, value: today },
        { field: "status", values: ["open", "in_progress", "Open", "In Progress"] },
      ],
    };
    const { fields } = fieldFiltersFromStructured(schema, structured, `overdue tasks before ${today}`);
    console.log("FIELDS", JSON.stringify(fields, null, 2));
    const matched = applyFieldFilters(schema, rows, fields);
    expect(matched.map((r) => r.id).sort()).toEqual(["Test 1", "Test 2", "Test 3", "notif"].sort());
  });

  it("resolveSearchFilters trustStructured matches", () => {
    const filters = resolveSearchFilters(
      schema,
      {
        field_filters: [
          { field: "due_date", operator: "lt", value: today },
          { field: "status", values: ["open", "in_progress", "Open", "In Progress"] },
        ],
      },
      `overdue tasks before ${today}`,
      { trustStructuredFilters: true },
    );
    console.log("RESOLVED", JSON.stringify(filters, null, 2));
    const matched = applyFieldFilters(schema, rows, filters.fields);
    expect(matched.map((r) => r.id).sort()).toEqual(["Test 1", "Test 2", "Test 3", "notif"].sort());
  });
});
