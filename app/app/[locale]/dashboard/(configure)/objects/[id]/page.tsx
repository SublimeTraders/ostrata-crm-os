import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { AdminServerError } from "@/components/admin/admin-server-error";
import { ConfigureBackLink } from "@/components/workspace/configure-back-link";
import { DeleteCustomObjectPanel } from "@/components/workspace/delete-schema-field-panel";
import { ModifyObjectApiNameForm } from "@/components/workspace/modify-schema-api-name";
import { ModifyObjectNameForm } from "@/components/workspace/modify-object-name";
import { ObjectFieldsSection } from "@/components/workspace/object-fields-section";
import { SchemaDetailGrid, SchemaDetailItem } from "@/components/workspace/schema-detail";
import { WorkspaceSettingsPageShell } from "@/components/workspace/workspace-settings-page-shell";
import { createClient } from "@/lib/supabase/server";
import {
  getCustomObjectSchema,
  isUserDeletableObject,
  listCustomObjectSchemasEnsuringDefaults,
} from "@/lib/workspace/custom-object-schemas";
import { effectiveObjectTimestamps } from "@/lib/workspace/effective-schema-timestamps";
import { formatSchemaDate } from "@/lib/workspace/format-schema-date";
import { fieldTypeDisplay } from "@/lib/workspace/field-types";
import {
  collectAuthorIds,
  formatAuthorLabel,
  resolveAuthorEmails,
} from "@/lib/workspace/resolve-author-emails";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";
import { getWorkspaceDefaultCurrency } from "@/lib/workspace/workspace-settings";
import { isUserDeletableField, isUserModifiableField } from "@/lib/workspace/schema-definition";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ guide?: string }>;
};

export async function generateMetadata({ params }: PageProps) {
  const { id } = await params;
  const [t, membership] = await Promise.all([
    getTranslations("configure.metadata"),
    requireWorkspaceAdmin(),
  ]);
  const supabase = await createClient();
  const { data } = await getCustomObjectSchema(supabase, membership.organizationId, id);
  return {
    title: data ? t("objectDetail", { name: data.name }) : t("objectDetailFallback"),
  };
}

export default async function WorkspaceObjectDetailPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const guideParams = await searchParams;
  const guideCreateField = guideParams.guide === "create-field";
  const [tDetail, tObjects, tServerError, membership] = await Promise.all([
    getTranslations("configure.schemaDetail"),
    getTranslations("configure.pages.objects"),
    getTranslations("configure.serverError.loadObject"),
    requireWorkspaceAdmin(),
  ]);
  const supabase = await createClient();

  const [{ data: schema, error }, { data: allSchemas }] = await Promise.all([
    getCustomObjectSchema(supabase, membership.organizationId, id),
    listCustomObjectSchemasEnsuringDefaults(supabase, membership.organizationId),
  ]);

  const lookupTargets = allSchemas.map((item) => ({ id: item.id, name: item.name }));

  if (error) {
    return (
      <WorkspaceSettingsPageShell>
        <AdminServerError title={tServerError("title")} message={error} />
      </WorkspaceSettingsPageShell>
    );
  }

  if (!schema) {
    notFound();
  }

  const { count: recordCount } = await supabase
    .from("custom_records")
    .select("*", { count: "exact", head: true })
    .eq("schema_id", id)
    .eq("org_id", membership.organizationId);

  const { createdAt, updatedAt, updatedBy } = effectiveObjectTimestamps(schema);

  const authorIds = collectAuthorIds(
    schema.createdBy,
    schema.updatedBy,
    updatedBy,
    ...schema.fields.flatMap((field) => [field.createdBy, field.updatedBy]),
  );
  const emailByUserId = await resolveAuthorEmails(authorIds);
  const workspaceDefaultCurrency = await getWorkspaceDefaultCurrency(
    supabase,
    membership.organizationId,
  );

  const fieldRows = schema.fields.map((field) => ({
    apiName: field.apiName,
    name: field.name,
    typeLabel: fieldTypeDisplay(field.type, field.maxLength),
    modifiableType: isUserModifiableField(field),
    fieldType: field.type,
    maxLength: field.maxLength,
    required: field.required === true,
    hiddenFromLayout: field.hiddenFromLayout === true,
    createdByLabel: formatAuthorLabel(field.createdBy, emailByUserId, {
      isSystem: field.createdBy === "system",
    }),
    createdAt: formatSchemaDate(field.createdAt),
    modifiedAt: formatSchemaDate(field.updatedAt),
    deletable: isUserDeletableField(field),
  }));

  return (
    <WorkspaceSettingsPageShell>
      <ConfigureBackLink href="/dashboard/objects" label={tObjects("title")} />
      <header className="mt-[length:var(--space-6)] flex flex-col gap-[length:var(--space-3)]">
        <p className="text-[length:var(--text-xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
          {tDetail("eyebrowObject")}
        </p>
        <h1 className="text-[length:var(--text-2xl)] font-semibold tracking-[var(--tracking-snug)] text-[var(--fg-1)]">
          {schema.name}
        </h1>
      </header>

      <section className="platform-admin-section mt-[length:var(--space-8)]">
        <SchemaDetailGrid>
          <ModifyObjectNameForm
            schemaId={schema.id}
            initialName={schema.name}
          />
          <SchemaDetailItem
            label={tDetail("createdBy")}
            value={formatAuthorLabel(schema.createdBy, emailByUserId, {
              isSystem: schema.isDefault,
            })}
          />
          <SchemaDetailItem
            label={tDetail("lastModifiedBy")}
            value={formatAuthorLabel(updatedBy ?? schema.updatedBy, emailByUserId, {
              isSystem: schema.isDefault && !updatedBy && !schema.updatedBy,
            })}
          />
          {schema.isDefault ? (
            <SchemaDetailItem label={tDetail("apiName")} value={schema.apiName} mono />
          ) : (
            <ModifyObjectApiNameForm schemaId={schema.id} initialApiName={schema.apiName} />
          )}
          <SchemaDetailItem label={tDetail("created")} value={formatSchemaDate(createdAt)} />
          <SchemaDetailItem label={tDetail("lastModified")} value={formatSchemaDate(updatedAt)} />
        </SchemaDetailGrid>
      </section>

      <ObjectFieldsSection
        schemaId={schema.id}
        objectName={schema.name}
        lookupTargets={lookupTargets}
        workspaceDefaultCurrency={workspaceDefaultCurrency}
        fields={fieldRows}
        guideCreateField={guideCreateField}
      />

      {isUserDeletableObject(schema) ? (
        <DeleteCustomObjectPanel
          schemaId={schema.id}
          objectName={schema.name}
          recordCount={recordCount ?? 0}
        />
      ) : null}
    </WorkspaceSettingsPageShell>
  );
}
