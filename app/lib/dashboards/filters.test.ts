import { describe, expect, it } from "vitest";

import {
  evaluateFilterGroup,
  evaluateRule,
  operandsForFieldType,
  resolveRelativeDateRange,
} from "@/lib/dashboards/filters";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";

const schema = {
  id: "schema-1",
  name: "Deals",
  apiName: "deals",
  createdBy: null,
  updatedBy: null,
  createdAt: null,
  updatedAt: null,
  isDefault: true,
  attachmentsEnabled: true,
  fields: [
    {
      name: "Name",
      apiName: "name",
      type: "text_short",
      maxLength: 120,
      createdBy: "system",
      updatedBy: "system",
      createdAt: "",
      updatedAt: "",
    },
    {
      name: "Stage",
      apiName: "stage",
      type: "select",
      maxLength: null,
      createdBy: "system",
      updatedBy: "system",
      createdAt: "",
      updatedAt: "",
      selectOptions: [
        { apiName: "open", label: "Open" },
        { apiName: "won", label: "Won" },
      ],
    },
    {
      name: "Close date",
      apiName: "close_date",
      type: "date",
      maxLength: null,
      createdBy: "system",
      updatedBy: "system",
      createdAt: "",
      updatedAt: "",
    },
    {
      name: "Notes",
      apiName: "notes",
      type: "text_long",
      maxLength: null,
      createdBy: "system",
      updatedBy: "system",
      createdAt: "",
      updatedAt: "",
    },
  ],
} as CustomObjectSchemaListItem;

function record(
  id: string,
  customData: Record<string, unknown>,
  name = id,
): PilotRecordListItem {
  return {
    id,
    name,
    customData,
    createdAt: null,
    updatedAt: null,
    createdBy: null,
    updatedBy: null,
  };
}

describe("operandsForFieldType", () => {
  it("returns text operands for text_short", () => {
    expect(operandsForFieldType("text_short")).toEqual([
      "contains",
      "does_not_contain",
      "is_empty",
      "is_not_empty",
    ]);
  });

  it("returns date operands for date", () => {
    expect(operandsForFieldType("date")).toContain("is_relative");
    expect(operandsForFieldType("date")).toContain("is_today");
  });
});

describe("evaluateRule", () => {
  it("matches contains case-insensitively", () => {
    const row = record("1", { notes: "Hello World" });
    expect(
      evaluateRule(row, schema, {
        id: "r1",
        fieldApiName: "notes",
        operand: "contains",
        value: "hello",
      }),
    ).toBe(true);
    expect(
      evaluateRule(row, schema, {
        id: "r2",
        fieldApiName: "notes",
        operand: "contains",
        value: "missing",
      }),
    ).toBe(false);
  });

  it("handles empty / not empty", () => {
    const empty = record("1", { notes: "" });
    const filled = record("2", { notes: "x" });
    expect(
      evaluateRule(empty, schema, {
        id: "r1",
        fieldApiName: "notes",
        operand: "is_empty",
      }),
    ).toBe(true);
    expect(
      evaluateRule(filled, schema, {
        id: "r2",
        fieldApiName: "notes",
        operand: "is_not_empty",
      }),
    ).toBe(true);
  });

  it("resolves relative date PAST_7_DAY", () => {
    const reference = new Date(2026, 7, 4); // Aug 4 2026
    const inRange = record("1", { close_date: "2026-08-01" });
    const outOfRange = record("2", { close_date: "2026-07-01" });
    expect(
      evaluateRule(
        inRange,
        schema,
        {
          id: "r1",
          fieldApiName: "close_date",
          operand: "is_relative",
          value: "PAST_7_DAY",
        },
        reference,
      ),
    ).toBe(true);
    expect(
      evaluateRule(
        outOfRange,
        schema,
        {
          id: "r2",
          fieldApiName: "close_date",
          operand: "is_relative",
          value: "PAST_7_DAY",
        },
        reference,
      ),
    ).toBe(false);
  });

  it("filters on system created_at datetime", () => {
    const reference = new Date(2026, 7, 4);
    const recent: PilotRecordListItem = {
      ...record("1", {}),
      createdAt: "2026-08-02T12:00:00.000Z",
    };
    const old: PilotRecordListItem = {
      ...record("2", {}),
      createdAt: "2026-06-01T12:00:00.000Z",
    };
    expect(
      evaluateRule(
        recent,
        schema,
        {
          id: "r1",
          fieldApiName: "created_at",
          operand: "is_relative",
          value: "PAST_7_DAY",
        },
        reference,
      ),
    ).toBe(true);
    expect(
      evaluateRule(
        old,
        schema,
        {
          id: "r2",
          fieldApiName: "created_at",
          operand: "is_relative",
          value: "PAST_7_DAY",
        },
        reference,
      ),
    ).toBe(false);
  });
});

describe("evaluateFilterGroup", () => {
  it("applies AND / OR logic", () => {
    const rows = [
      record("1", { notes: "alpha", stage: "open" }),
      record("2", { notes: "beta", stage: "won" }),
      record("3", { notes: "alpha", stage: "won" }),
    ];
    const andResult = evaluateFilterGroup(rows, schema, {
      id: "g1",
      logic: "and",
      rules: [
        { id: "r1", fieldApiName: "notes", operand: "contains", value: "alpha" },
        { id: "r2", fieldApiName: "stage", operand: "is", value: "won" },
      ],
    });
    expect(andResult.map((r) => r.id)).toEqual(["3"]);

    const orResult = evaluateFilterGroup(rows, schema, {
      id: "g2",
      logic: "or",
      rules: [
        { id: "r1", fieldApiName: "notes", operand: "contains", value: "beta" },
        { id: "r2", fieldApiName: "stage", operand: "is", value: "open" },
      ],
    });
    expect(orResult.map((r) => r.id).sort()).toEqual(["1", "2"]);
  });
});

describe("resolveRelativeDateRange", () => {
  it("builds THIS_1_MONTH bounds", () => {
    const range = resolveRelativeDateRange("THIS_1_MONTH", new Date(2026, 7, 15));
    expect(range).not.toBeNull();
    expect(range!.from.getFullYear()).toBe(2026);
    expect(range!.from.getMonth()).toBe(7);
    expect(range!.from.getDate()).toBe(1);
    expect(range!.to.getMonth()).toBe(8);
    expect(range!.to.getDate()).toBe(1);
  });
});
