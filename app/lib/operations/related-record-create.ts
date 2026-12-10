import {
  lookupDisplayKey,
  lookupSchemaIdKey,
} from "@/lib/operations/record-display";

export type RelatedRecordCreateTarget = {
  parentSchemaId: string;
  parentRecordId: string;
  parentRecordName: string;
  childSchemaId: string;
  fieldApiName: string;
};

/** Initial field values when creating a child record from a related-records panel. */
export function buildRelatedRecordSeedValues(
  target: RelatedRecordCreateTarget,
): Record<string, string> {
  return {
    [target.fieldApiName]: target.parentRecordId,
    [lookupDisplayKey(target.fieldApiName)]: target.parentRecordName,
    [lookupSchemaIdKey(target.fieldApiName)]: target.parentSchemaId,
  };
}
