import { describe, expect, it } from "vitest";

import {
  aggregateOpsForFieldType,
  coerceAggregateOp,
  DEFAULT_DATE_GRANULARITY,
  isDateLikeFieldType,
} from "@/lib/dashboards/chart-aggregate";
import { getChartWidgetData } from "@/lib/dashboards/chart-data";
import type { ChartConfiguration } from "@/lib/dashboards/types";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";

const schema = {
  id: "schema-contacts",
  name: "Contacts",
  apiName: "contacts",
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
      name: "Amount",
      apiName: "amount",
      type: "currency",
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
  opts: {
    customData?: Record<string, unknown>;
    createdAt?: string | null;
    createdBy?: string | null;
    createdByLabel?: string;
  } = {},
): PilotRecordListItem {
  return {
    id,
    name: id,
    customData: opts.customData ?? {},
    createdAt: opts.createdAt ?? null,
    updatedAt: null,
    createdBy: opts.createdBy ?? null,
    updatedBy: null,
    createdByLabel: opts.createdByLabel,
  };
}

function baseConfig(
  partial: Partial<ChartConfiguration> = {},
): ChartConfiguration {
  return {
    configurationType: "graph",
    chartType: "bar",
    sourceSchemaId: schema.id,
    aggregateOp: "count",
    numberFormat: "short",
    ...partial,
  };
}

describe("chart-aggregate helpers", () => {
  it("detects date-like types", () => {
    expect(isDateLikeFieldType("date")).toBe(true);
    expect(isDateLikeFieldType("datetime")).toBe(true);
    expect(isDateLikeFieldType("text_short")).toBe(false);
  });

  it("limits ops with no measure field to count all", () => {
    expect(aggregateOpsForFieldType(null, "bar")).toEqual(["count"]);
  });

  it("adds math ops for currency fields", () => {
    expect(aggregateOpsForFieldType("currency", "bar")).toContain("sum");
    expect(aggregateOpsForFieldType("currency", "bar")).toContain("avg");
  });

  it("coerces invalid ops back to an allowed one", () => {
    expect(coerceAggregateOp("sum", null, "bar")).toBe("count");
    expect(coerceAggregateOp("sum", "currency", "bar")).toBe("sum");
  });
});

describe("getChartWidgetData axis aggregations", () => {
  const records = [
    record("1", {
      createdAt: "2026-01-10T12:00:00.000Z",
      createdBy: "u1",
      createdByLabel: "Andrei",
    }),
    record("2", {
      createdAt: "2026-01-20T12:00:00.000Z",
      createdBy: "u2",
      createdByLabel: "Elena",
    }),
    record("3", {
      createdAt: "2026-02-05T12:00:00.000Z",
      createdBy: "u1",
      createdByLabel: "Andrei",
    }),
  ];

  it("formats day buckets like Jan 15, 2026", () => {
    const data = getChartWidgetData({
      schema,
      records: [
        record("d1", { createdAt: "2026-01-15T12:00:00.000Z" }),
        record("d2", { createdAt: "2026-01-17T12:00:00.000Z" }),
      ],
      config: baseConfig({
        primaryAxisField: "created_at",
        dateGranularity: "day",
        aggregateOp: "count",
      }),
    });

    expect(data.series.map((s) => s.name)).toEqual([
      "Jan 15, 2026",
      "Jan 17, 2026",
    ]);
  });

  it("formats week buckets with readable week-start dates", () => {
    const bucket = getChartWidgetData({
      schema,
      records: [record("w1", { createdAt: "2026-06-10T12:00:00.000Z" })],
      config: baseConfig({
        primaryAxisField: "created_at",
        dateGranularity: "week",
        aggregateOp: "count",
      }),
    });
    expect(bucket.series[0]?.name).toBe("Week of Jun 8, 2026");
  });

  it("defaults date axis buckets to month when granularity omitted", () => {
    const data = getChartWidgetData({
      schema,
      records,
      config: baseConfig({
        primaryAxisField: "created_at",
        aggregateOp: "count",
      }),
    });

    expect(data.series.map((s) => s.key)).toEqual(["2026-01", "2026-02"]);
    expect(data.series.map((s) => s.value)).toEqual([2, 1]);
    expect(data.series.map((s) => s.name)).toEqual(["Jan 2026", "Feb 2026"]);
    expect(data.axisXLabel).toBe("Creation date");
    expect(data.axisYLabel).toBe("Count");
    expect(DEFAULT_DATE_GRANULARITY).toBe("month");
  });

  it("counts contacts by date on X and created by as series (group by)", () => {
    const data = getChartWidgetData({
      schema,
      records,
      config: baseConfig({
        primaryAxisField: "created_at",
        dateGranularity: "month",
        aggregateOp: "count",
        secondaryGroupByField: "created_by",
      }),
    });

    expect(data.seriesGroups?.map((g) => g.label).sort()).toEqual([
      "Andrei",
      "Elena",
    ]);
    const andrei = data.seriesGroups?.find((g) => g.label === "Andrei");
    expect(andrei?.points.map((p) => p.value)).toEqual([1, 1]);
    const elena = data.seriesGroups?.find((g) => g.label === "Elena");
    expect(elena?.points.map((p) => p.value)).toEqual([1, 0]);
  });

  it("sums a measure field per X category", () => {
    const data = getChartWidgetData({
      schema,
      records: [
        record("a", {
          createdAt: "2026-01-01T00:00:00.000Z",
          customData: { amount: "10" },
        }),
        record("b", {
          createdAt: "2026-01-15T00:00:00.000Z",
          customData: { amount: "5" },
        }),
        record("c", {
          createdAt: "2026-02-01T00:00:00.000Z",
          customData: { amount: "20" },
        }),
      ],
      config: baseConfig({
        primaryAxisField: "created_at",
        dateGranularity: "month",
        aggregateField: "amount",
        aggregateOp: "sum",
      }),
    });

    expect(data.series.map((s) => s.value)).toEqual([15, 20]);
  });
});
