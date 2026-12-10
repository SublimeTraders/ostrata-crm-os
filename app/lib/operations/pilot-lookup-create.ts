import {
  lookupDisplayKey,
  lookupSchemaIdKey,
} from "@/lib/operations/record-display";
import type { PilotRecordCard } from "@/lib/operations/types";

/** Values for inline edit and {@link updatePilotRecordAction}. */
export function buildLookupFieldValuePatch(
  fieldApiName: string,
  linkedRecordId: string,
  linkedDisplayName: string,
  targetSchemaId: string,
): Record<string, string> {
  return {
    [fieldApiName]: linkedRecordId,
    [lookupDisplayKey(fieldApiName)]: linkedDisplayName,
    [lookupSchemaIdKey(fieldApiName)]: targetSchemaId,
  };
}

export function applyLookupPatchToRecordCard(
  card: PilotRecordCard,
  patch: Record<string, string>,
): PilotRecordCard {
  return {
    ...card,
    customData: { ...card.customData, ...patch },
  };
}

export type PilotPendingLookupFill = {
  parentSchemaId: string;
  parentRecordId: string;
  parentFieldApiName: string;
  targetSchemaId: string;
};

export type PilotLookupCreateRequest = PilotPendingLookupFill & {
  targetSchemaName: string;
  applyToParentValues?: (patch: Record<string, string>) => void;
};
