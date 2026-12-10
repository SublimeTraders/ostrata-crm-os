import type { PilotRecordListField } from "@/lib/operations/types";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

/** Resolve lookup target schema id from live schemas when thread meta is stale. */
export function resolveLookupTargetSchemaId(
  field: Pick<PilotRecordListField, "apiName" | "lookup">,
  schemas: CustomObjectSchemaListItem[],
): string | undefined {
  const fromMeta = field.lookup?.targetSchemaId?.trim();
  // Prefer the field's own target. Users is omitted from object lists, so it
  // will not appear in `schemas` even when the lookup is valid.
  if (fromMeta) {
    return fromMeta;
  }

  for (const schema of schemas) {
    const definition = schema.fields.find(
      (item) =>
        item.apiName === field.apiName &&
        item.type === "lookup" &&
        item.lookup?.targetSchemaId,
    );
    if (definition?.lookup?.targetSchemaId) {
      return definition.lookup.targetSchemaId;
    }
  }

  return undefined;
}
