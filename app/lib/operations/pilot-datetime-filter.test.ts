import { describe, expect, it } from "vitest";

import {
  buildDateFieldFilter,
  buildFieldFilter,
  recordMatchesFieldFilter,
  applyFieldFilters,
} from "@/lib/operations/pilot-record-filters";
import { fieldFiltersFromStructured } from "@/lib/ai/structured-search-filters";
import { formatIsoDateLocal } from "@/lib/dates/format-iso-date";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";

function tasksSchema(dueType: "date" | "datetime"): CustomObjectSchemaListItem {
  return {
    id: "schema-tasks",
    orgId: "org-1",
    name: "Tasks",
    apiName: "tasks",
    fields: [
      { name: "Title", apiName: "title", type: "text_short", required: true, maxLength: 120, createdBy: "system", updatedBy: "system", createdAt: "", updatedAt: "" },
      { name: "Due date", apiName: "due_date", type: dueType, required: false, maxLength: null, createdBy: "system", updatedBy: "system", createdAt: "", updatedAt: "" },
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
}

function record(
  id: string,
  customData: Record<string, unknown>,
): PilotRecordListItem {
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

describe("datetime due_date filtering", () => {
  const today = formatIsoDateLocal(new Date());

  it("buildDateFieldFilter accepts datetime fields", () => {
    const schema = tasksSchema("datetime");
    const filter = buildDateFieldFilter(schema, "due_date", "lt", today);
    expect(filter).not.toBeNull();
    expect(filter?.dateOp).toBe("lt");
    expect(filter?.dateValue).toBe(today);
  });

  it("buildFieldFilter uses dateOp for datetime ISO values", () => {
    const schema = tasksSchema("datetime");
    const filter = buildFieldFilter(schema, "due_date", "2025-01-15");
    expect(filter?.dateOp).toBe("eq");
    expect(filter?.dateValue).toBe("2025-01-15");
  });

  it("matches overdue datetime values stored with time component", () => {
    const schema = tasksSchema("datetime");
    const filter = buildDateFieldFilter(schema, "due_date", "lt", today)!;
    const overdue = record("t1", {
      due_date: "2020-06-15T09:00:00.000Z",
      status: "open",
    });
    const future = record("t2", {
      due_date: "2099-01-01T09:00:00.000Z",
      status: "open",
    });

    expect(
      recordMatchesFieldFilter(overdue, filter, { fieldType: "datetime" }),
    ).toBe(true);
    expect(
      recordMatchesFieldFilter(future, filter, { fieldType: "datetime" }),
    ).toBe(false);
  });

  it("applyFieldFilters works for both date and datetime schemas", () => {
    for (const dueType of ["date", "datetime"] as const) {
      const schema = tasksSchema(dueType);
      const filter = buildDateFieldFilter(schema, "due_date", "lt", today)!;
      const rows = [
        record("old", {
          due_date:
            dueType === "datetime" ? "2019-01-01T12:00:00.000Z" : "2019-01-01",
        }),
        record("new", {
          due_date:
            dueType === "datetime" ? "2099-12-01T12:00:00.000Z" : "2099-12-01",
        }),
      ];
      const matched = applyFieldFilters(schema, rows, [filter]);
      expect(matched.map((r) => r.id)).toEqual(["old"]);
    }
  });

  it("structured overdue value coerces on datetime fields", () => {
    const schema = tasksSchema("datetime");
    const { fields } = fieldFiltersFromStructured(schema, {
      field_filters: [{ field: "due_date", value: "overdue" }],
    });
    expect(fields.length).toBeGreaterThan(0);
    expect(fields[0]?.dateOp).toBe("lt");
  });

  it("status synonym completed maps to done", () => {
    const schema = tasksSchema("datetime");
    const filter = buildFieldFilter(schema, "status", "completed");
    expect(filter?.matchValues.some((v) => /done/i.test(v))).toBe(true);
  });
});
