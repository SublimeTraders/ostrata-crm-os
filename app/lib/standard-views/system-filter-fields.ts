import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";

/** Reserved api names for Standard View filters on audit columns (not schema fields). */
export const STANDARD_VIEW_SYSTEM_FILTER_API = {
  createdAt: "created_at",
  updatedAt: "updated_at",
  createdBy: "created_by",
  updatedBy: "updated_by",
} as const;

export type StandardViewSystemFilterApiName =
  (typeof STANDARD_VIEW_SYSTEM_FILTER_API)[keyof typeof STANDARD_VIEW_SYSTEM_FILTER_API];

const SYSTEM_DATE_APIS = new Set<string>([
  STANDARD_VIEW_SYSTEM_FILTER_API.createdAt,
  STANDARD_VIEW_SYSTEM_FILTER_API.updatedAt,
]);

const SYSTEM_AUTHOR_APIS = new Set<string>([
  STANDARD_VIEW_SYSTEM_FILTER_API.createdBy,
  STANDARD_VIEW_SYSTEM_FILTER_API.updatedBy,
]);

export function isStandardViewSystemDateFilterApi(apiName: string): boolean {
  return SYSTEM_DATE_APIS.has(apiName);
}

export function isStandardViewSystemAuthorFilterApi(apiName: string): boolean {
  return SYSTEM_AUTHOR_APIS.has(apiName);
}

export function isStandardViewSystemFilterApi(apiName: string): boolean {
  return (
    isStandardViewSystemDateFilterApi(apiName) ||
    isStandardViewSystemAuthorFilterApi(apiName)
  );
}

function systemField(
  apiName: string,
  name: string,
  type: string,
): SchemaFieldDefinition {
  return {
    name,
    apiName,
    type,
    maxLength: null,
    createdBy: "system",
    updatedBy: "system",
    createdAt: "",
    updatedAt: "",
  };
}

/** Virtual filter fields appended after schema fields in Standard Views. */
export function buildStandardViewSystemFilterFields(labels: {
  created: string;
  createdBy: string;
  lastModified: string;
  lastModifiedBy: string;
}): SchemaFieldDefinition[] {
  return [
    systemField(STANDARD_VIEW_SYSTEM_FILTER_API.createdAt, labels.created, "datetime"),
    systemField(
      STANDARD_VIEW_SYSTEM_FILTER_API.createdBy,
      labels.createdBy,
      "text",
    ),
    systemField(
      STANDARD_VIEW_SYSTEM_FILTER_API.updatedAt,
      labels.lastModified,
      "datetime",
    ),
    systemField(
      STANDARD_VIEW_SYSTEM_FILTER_API.updatedBy,
      labels.lastModifiedBy,
      "text",
    ),
  ];
}
