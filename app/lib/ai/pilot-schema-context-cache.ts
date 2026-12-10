import { createHash } from "node:crypto";

import {
  buildPilotSchemaContext,
  PILOT_SCHEMA_CONTEXT_FORMAT_VERSION,
} from "@/lib/ai/pilot-schema-context";
import { buildPilotCrudSchemaContext } from "@/lib/ai/pilot-crud-schema-context";
import { getOrganizationSchemaVersion } from "@/lib/ai/schema-version";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

export type PilotSchemaContextKind = "search" | "crud";

function buildCacheScope(schemaVersion: number, schemas: CustomObjectSchemaListItem[]): string {
  const ids = schemas
    .map((s) => s.id)
    .sort()
    .join(",");
  const hash = createHash("sha256").update(ids).digest("hex").slice(0, 16);
  return `v${schemaVersion}:f${PILOT_SCHEMA_CONTEXT_FORMAT_VERSION}:${hash}`;
}

function buildContext(
  kind: PilotSchemaContextKind,
  schemas: CustomObjectSchemaListItem[],
): string {
  return kind === "crud"
    ? buildPilotCrudSchemaContext(schemas)
    : buildPilotSchemaContext(schemas);
}

export async function getCachedPilotSchemaContext(input: {
  organizationId: string;
  schemas: CustomObjectSchemaListItem[];
  kind: PilotSchemaContextKind;
  schemaVersion?: number;
}): Promise<string> {
  const schemaVersion =
    input.schemaVersion ?? (await getOrganizationSchemaVersion(input.organizationId));
  const cacheScope = buildCacheScope(schemaVersion, input.schemas);
  const service = createServiceRoleClient();

  const { data: cached, error: readError } = await service
    .from("pilot_schema_context_cache")
    .select("content")
    .eq("organization_id", input.organizationId)
    .eq("cache_scope", cacheScope)
    .eq("context_kind", input.kind)
    .maybeSingle();

  if (!readError && cached?.content) {
    return cached.content;
  }

  const content = buildContext(input.kind, input.schemas);

  const { error: writeError } = await service.from("pilot_schema_context_cache").upsert(
    {
      organization_id: input.organizationId,
      cache_scope: cacheScope,
      context_kind: input.kind,
      content,
      built_at: new Date().toISOString(),
    },
    { onConflict: "organization_id,cache_scope,context_kind" },
  );

  if (writeError) {
    console.error("[pilot-schema-cache] write", writeError);
  }

  return content;
}
