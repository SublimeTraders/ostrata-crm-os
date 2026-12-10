import { getTranslations } from "next-intl/server";

import { AdminServerError } from "@/components/admin/admin-server-error";
import { WorkspaceObjectsSection } from "@/components/workspace/workspace-objects-section";
import type { WorkspaceObjectRow } from "@/components/workspace/workspace-objects-section";
import { WorkspaceSettingsPageHeader } from "@/components/workspace/workspace-settings-page-header";
import { WorkspaceSettingsPageShell } from "@/components/workspace/workspace-settings-page-shell";
import { createClient } from "@/lib/supabase/server";
import {
  isUserDeletableObject,
  listCustomObjectSchemasEnsuringDefaults,
} from "@/lib/workspace/custom-object-schemas";
import { effectiveObjectTimestamps } from "@/lib/workspace/effective-schema-timestamps";
import { formatSchemaDate } from "@/lib/workspace/format-schema-date";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";

export const metadata = {
  title: "Objects — Setup",
};

export const dynamic = "force-dynamic";

export default async function WorkspaceObjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error: queryError } = await searchParams;
  const [t, tEyebrow] = await Promise.all([
    getTranslations("configure.pages.objects"),
    getTranslations("configure.eyebrows"),
  ]);
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const { data: schemas, error } = await listCustomObjectSchemasEnsuringDefaults(
    supabase,
    membership.organizationId,
  );

  if (error) {
    console.error("[dashboard/objects] custom_object_schemas", error);
  }

  const schemaList = schemas ?? [];
  const recordCountBySchemaId = new Map<string, number>();

  const deletableSchemas = schemaList.filter(isUserDeletableObject);
  if (deletableSchemas.length > 0) {
    const counts = await Promise.all(
      deletableSchemas.map(async (schema) => {
        const { count, error: recordCountError } = await supabase
          .from("custom_records")
          .select("*", { count: "exact", head: true })
          .eq("org_id", membership.organizationId)
          .eq("schema_id", schema.id);

        if (recordCountError) {
          console.error("[dashboard/objects] custom_records count", recordCountError);
          return [schema.id, 0] as const;
        }

        return [schema.id, count ?? 0] as const;
      }),
    );

    for (const [schemaId, count] of counts) {
      recordCountBySchemaId.set(schemaId, count);
    }
  }

  const objectRows: WorkspaceObjectRow[] = schemaList.map((schema) => {
    const { updatedAt } = effectiveObjectTimestamps(schema);
    return {
      id: schema.id,
      name: schema.name,
      apiName: schema.apiName,
      objectType: schema.isDefault ? "standard" : "custom",
      fieldCount: schema.fields.length,
      lastModified: formatSchemaDate(updatedAt),
      deletable: isUserDeletableObject(schema),
      recordCount: recordCountBySchemaId.get(schema.id) ?? 0,
    };
  });

  return (
    <WorkspaceSettingsPageShell>
      <WorkspaceSettingsPageHeader
        eyebrow={tEyebrow("dataModel")}
        title={t("title")}
        description={t("description")}
      />

      {error ? (
        <AdminServerError
          title="Could not load objects"
          message={error}
          hint="Confirm custom_object_schemas exists in Supabase and RLS allows workspace admins to read rows for their org."
        />
      ) : (
        <WorkspaceObjectsSection schemas={objectRows} initialError={queryError ?? null} />
      )}
    </WorkspaceSettingsPageShell>
  );
}
