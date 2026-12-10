import { defaultReportColumnApiNames } from "@/lib/operations/parse-report-args";
import {
  buildColumns,
  recordsToRows,
} from "@/lib/operations/pilot-report-builder";
import type { PilotDashboardDataSet } from "@/lib/operations/types";
import type {
  LiveViewDataset,
  LiveViewRuntimeSeed,
  LiveViewSeedRecord,
} from "@/lib/live-views/types";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";

export function liveViewSchemaKey(schema: {
  apiName: string;
  name: string;
}): string {
  return (
    schema.apiName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "") || schema.name.toLowerCase().replace(/\s+/g, "_")
  );
}

export function mapPilotDatasetsToLiveView(
  datasets: Record<string, PilotDashboardDataSet>,
): Record<string, LiveViewDataset> {
  const out: Record<string, LiveViewDataset> = {};

  for (const ds of Object.values(datasets)) {
    out[ds.key] = {
      key: ds.key,
      objectName: ds.objectName,
      kind: ds.kind,
      metricValue: ds.metricValue,
      metricLabel: ds.metricLabel,
      series: ds.series?.map((p) => ({ name: p.name, value: p.value })),
      seriesLabel: ds.seriesLabel,
      tableColumns: ds.tableColumns?.map((c) => ({
        apiName: c.apiName,
        label: c.label,
      })),
      tableRows: ds.tableRows?.map((r) => ({
        id: r.id,
        cells: r.cells,
      })),
    };
  }

  return out;
}

function seedRecordToPilotListItem(record: LiveViewSeedRecord): PilotRecordListItem {
  const customData: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record.customData)) {
    customData[key] = value;
  }
  return {
    id: record.id,
    name: record.name,
    customData,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    createdBy: null,
    updatedBy: null,
  };
}

/** Full record list datasets for interactive list views (all seeded rows, not just 10). */
export function augmentLiveViewListDatasets(
  seed: LiveViewRuntimeSeed,
  schemas: CustomObjectSchemaListItem[],
  workspaceDefaultCurrency?: string,
): LiveViewRuntimeSeed {
  const datasets = { ...seed.datasets };

  for (const schema of schemas) {
    const prefix = liveViewSchemaKey(schema);
    const listKey = `${prefix}_list`;
    const schemaRecords = seed.records.filter((record) => record.schemaId === schema.id);
    const columnApiNames = defaultReportColumnApiNames(schema);
    const columns = buildColumns(schema, columnApiNames);
    const pilotRecords = schemaRecords.map(seedRecordToPilotListItem);
    const rows = recordsToRows(
      schema,
      pilotRecords,
      columns,
      workspaceDefaultCurrency,
    );

    datasets[listKey] = {
      key: listKey,
      objectName: schema.name,
      kind: "table",
      tableColumns: columns.map((column) => ({
        apiName: column.apiName,
        label: column.label,
      })),
      tableRows: rows,
    };
  }

  return { ...seed, datasets };
}
