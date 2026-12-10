import {
  STANDARD_VIEW_SYSTEM_FILTER_API,
  isStandardViewSystemFilterApi,
} from "@/lib/standard-views/system-filter-fields";

export { isStandardViewSystemFilterApi };

export type DashboardSystemFieldDef = {
  apiName: string;
  name: string;
  type: string;
};

/** Virtual audit fields for chart axes / filters (not on schema.fields). */
export function buildDashboardSystemFields(labels: {
  created: string;
  createdBy: string;
  lastModified: string;
  lastModifiedBy: string;
}): DashboardSystemFieldDef[] {
  return [
    {
      apiName: STANDARD_VIEW_SYSTEM_FILTER_API.createdAt,
      name: labels.created,
      type: "datetime",
    },
    {
      apiName: STANDARD_VIEW_SYSTEM_FILTER_API.createdBy,
      name: labels.createdBy,
      type: "text",
    },
    {
      apiName: STANDARD_VIEW_SYSTEM_FILTER_API.updatedAt,
      name: labels.lastModified,
      type: "datetime",
    },
    {
      apiName: STANDARD_VIEW_SYSTEM_FILTER_API.updatedBy,
      name: labels.lastModifiedBy,
      type: "text",
    },
  ];
}

export function dashboardSystemFieldType(apiName: string): string | null {
  switch (apiName) {
    case STANDARD_VIEW_SYSTEM_FILTER_API.createdAt:
    case STANDARD_VIEW_SYSTEM_FILTER_API.updatedAt:
      return "datetime";
    case STANDARD_VIEW_SYSTEM_FILTER_API.createdBy:
    case STANDARD_VIEW_SYSTEM_FILTER_API.updatedBy:
      return "text";
    default:
      return null;
  }
}

export function mergeSchemaFieldsWithSystemFields<
  T extends { apiName: string; name: string; type: string },
>(fields: T[], systemFields: DashboardSystemFieldDef[]): Array<T | DashboardSystemFieldDef> {
  const existing = new Set(fields.map((f) => f.apiName));
  const extras = systemFields.filter((f) => !existing.has(f.apiName));
  return [...fields, ...extras];
}
