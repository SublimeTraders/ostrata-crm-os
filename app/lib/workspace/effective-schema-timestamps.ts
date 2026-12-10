import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

function earliest(isoDates: string[]): string | null {
  if (isoDates.length === 0) {
    return null;
  }
  return isoDates.reduce((min, value) => (value < min ? value : min));
}

function latest(isoDates: string[]): string | null {
  if (isoDates.length === 0) {
    return null;
  }
  return isoDates.reduce((max, value) => (value > max ? value : max));
}

/** Uses row metadata when present; otherwise derives from field definitions. */
export function effectiveObjectTimestamps(schema: CustomObjectSchemaListItem): {
  createdAt: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
} {
  const fieldCreated = schema.fields.map((field) => field.createdAt);
  const fieldUpdated = schema.fields.map((field) => field.updatedAt);
  const latestFieldUpdatedBy =
    fieldUpdated.length > 0
      ? schema.fields.reduce((latestField, field) =>
          field.updatedAt >= latestField.updatedAt ? field : latestField,
        ).updatedBy
      : null;

  return {
    createdAt: schema.createdAt ?? earliest(fieldCreated),
    updatedAt: schema.updatedAt ?? latest(fieldUpdated),
    updatedBy: schema.updatedBy ?? latestFieldUpdatedBy,
  };
}
