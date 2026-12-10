import { createClient } from "@/lib/supabase/server";
import { assertCanViewSchema } from "@/lib/operations/member-record-permissions";
import { getMemberPermissionCapabilities } from "@/lib/workspace/member-permissions";
import { canViewSchema } from "@/lib/workspace/permission-resolution";
import { lookupRelationshipType } from "@/lib/workspace/object-links";
import { loadPilotSchemas } from "@/lib/workspace/pilot-records";
import {
  countRelatedRecordsByRelation,
  getReverseLookupRelations,
  type ReverseLookupRelation,
} from "@/lib/workspace/related-records";

export type RelatedRecordRelationSummary = ReverseLookupRelation & {
  count: number;
};

export async function resolveRelatedRecordRelations(
  organizationId: string,
  userId: string,
  schemaId: string,
  recordId: string,
): Promise<RelatedRecordRelationSummary[]> {
  const supabase = await createClient();
  const [capabilities, { schemas, error: schemaError }] = await Promise.all([
    getMemberPermissionCapabilities(supabase, organizationId, userId),
    loadPilotSchemas(supabase, organizationId),
  ]);

  if (schemaError) {
    return [];
  }

  const viewDenied = assertCanViewSchema(capabilities, schemaId);
  if (viewDenied) {
    return [];
  }

  const parentSchema = schemas.find((item) => item.id === schemaId);
  if (!parentSchema) {
    return [];
  }

  const relations = getReverseLookupRelations(parentSchema, schemas).filter((relation) =>
    canViewSchema(capabilities, relation.childSchemaId),
  );

  const counts = await countRelatedRecordsByRelation(
    supabase,
    organizationId,
    recordId,
    relations,
  );

  return relations.map((relation) => ({
    ...relation,
    count:
      counts.get(
        `${lookupRelationshipType(relation.fieldApiName)}::${relation.childSchemaId}`,
      ) ?? 0,
  }));
}
