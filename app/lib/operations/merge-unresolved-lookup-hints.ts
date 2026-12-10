import { lookupDisplayKey, lookupSchemaIdKey } from "@/lib/operations/record-display";
import { isLookupField } from "@/lib/workspace/object-links";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { PilotRecordCreatedMeta } from "@/lib/operations/types";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Ensure unresolved lookup text from NL extraction survives into the review card. */
export function mergeUnresolvedLookupHintsIntoMeta(
  meta: PilotRecordCreatedMeta,
  fields: Record<string, string>,
  schema: CustomObjectSchemaListItem,
): PilotRecordCreatedMeta {
  const card = meta.records[0];
  if (!card) {
    return meta;
  }

  const customData = { ...card.customData };
  let changed = false;

  for (const field of schema.fields) {
    if (!isLookupField(field)) {
      continue;
    }

    const apiName = field.apiName;
    const displayKey = lookupDisplayKey(apiName);
    const existingDisplay = customData[displayKey]?.trim() ?? "";
    const existingId = customData[apiName]?.trim() ?? "";

    if (existingDisplay || (existingId && UUID_RE.test(existingId))) {
      continue;
    }

    const hint =
      fields[displayKey]?.trim() ||
      fields[apiName]?.trim() ||
      "";
    if (!hint || UUID_RE.test(hint)) {
      continue;
    }

    customData[displayKey] = hint;
    delete customData[apiName];
    const targetSchemaId =
      fields[lookupSchemaIdKey(apiName)]?.trim() || field.lookup?.targetSchemaId;
    if (targetSchemaId) {
      customData[lookupSchemaIdKey(apiName)] = targetSchemaId;
    }
    changed = true;
  }

  if (!changed) {
    return meta;
  }

  return {
    ...meta,
    records: [{ ...card, customData }],
  };
}
