import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { AdminServerError } from "@/components/admin/admin-server-error";
import { ConfigureBackLink } from "@/components/workspace/configure-back-link";
import {
  DeleteSchemaFieldPanel,
  ModifySchemaFieldTypeControl,
} from "@/components/workspace/delete-schema-field-panel";
import { ModifyFieldNameForm } from "@/components/workspace/modify-field-name";
import { ModifyFieldApiNameForm } from "@/components/workspace/modify-schema-api-name";
import { SchemaDetailGrid, SchemaDetailItem } from "@/components/workspace/schema-detail";
import { WorkspaceSettingsPageShell } from "@/components/workspace/workspace-settings-page-shell";
import { createClient } from "@/lib/supabase/server";
import { getCustomObjectSchema } from "@/lib/workspace/custom-object-schemas";
import { formatSchemaDate } from "@/lib/workspace/format-schema-date";
import { localizedFieldTypeDisplay } from "@/lib/workspace/localized-field-type";
import {
  collectAuthorIds,
  formatAuthorLabel,
  resolveAuthorEmails,
} from "@/lib/workspace/resolve-author-emails";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";
import { getWorkspaceDefaultCurrency } from "@/lib/workspace/workspace-settings";
import { ModifyCurrencyFieldConfig } from "@/components/workspace/currency-code-select";
import { FieldLayoutVisibilityToggle } from "@/components/workspace/field-layout-visibility-toggle";
import { ModifySelectFieldOptions } from "@/components/workspace/modify-select-field-options";
import {
  canEditCurrencyFieldConfig,
  canEditFieldApiName,
  canEditFieldName,
  canEditSelectFieldOptions,
  isUserDeletableField,
  isUserModifiableField,
} from "@/lib/workspace/schema-definition";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ objectId: string; fieldApiName: string }>;
};

export async function generateMetadata({ params }: PageProps) {
  const { objectId, fieldApiName } = await params;
  const [t, membership] = await Promise.all([
    getTranslations("configure.metadata"),
    requireWorkspaceAdmin(),
  ]);
  const supabase = await createClient();
  const { data: schema } = await getCustomObjectSchema(
    supabase,
    membership.organizationId,
    objectId,
  );
  const field = schema?.fields.find((item) => item.apiName === fieldApiName);
  return {
    title: field ? t("fieldDetail", { name: field.name }) : t("fieldDetailFallback"),
  };
}

export default async function WorkspaceFieldDetailPage({ params }: PageProps) {
  const { objectId, fieldApiName } = await params;
  const [tDetail, tFields, tCreateForm, tFieldTypes, tServerError, membership] = await Promise.all([
    getTranslations("configure.schemaDetail"),
    getTranslations("configure.pages.fields"),
    getTranslations("configure.fieldsPage.createForm"),
    getTranslations("configure.fieldTypes"),
    getTranslations("configure.serverError.loadField"),
    requireWorkspaceAdmin(),
  ]);
  const supabase = await createClient();

  const { data: schema, error } = await getCustomObjectSchema(
    supabase,
    membership.organizationId,
    objectId,
  );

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

  const field = schema.fields.find((item) => item.apiName === fieldApiName);
  if (!field) {
    notFound();
  }

  const lookupTarget =
    field.lookup != null
      ? (await getCustomObjectSchema(supabase, membership.organizationId, field.lookup.targetSchemaId))
          .data?.name
      : null;

  const authorIds = collectAuthorIds(field.createdBy, field.updatedBy);
  const emailByUserId = await resolveAuthorEmails(authorIds);
  const canEditName = canEditFieldName();
  const canEditApiName = canEditFieldApiName(field, schema.isDefault);
  const workspaceDefaultCurrency = await getWorkspaceDefaultCurrency(
    supabase,
    membership.organizationId,
  );

  return (
    <WorkspaceSettingsPageShell>
      <ConfigureBackLink href="/dashboard/fields" label={tFields("title")} />
      <header className="mt-[length:var(--space-6)] flex flex-col gap-[length:var(--space-3)]">
        <p className="text-[length:var(--text-xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
          {schema.name}
        </p>
        <h1 className="text-[length:var(--text-2xl)] font-semibold tracking-[var(--tracking-snug)] text-[var(--fg-1)]">
          {field.name}
        </h1>
      </header>

      <section className="platform-admin-section mt-[length:var(--space-8)]">
        <SchemaDetailGrid>
          <ModifyFieldNameForm
            schemaId={objectId}
            fieldApiName={field.apiName}
            initialName={field.name}
            modifiable={canEditName}
          />
          <SchemaDetailItem
            label={tDetail("createdBy")}
            value={formatAuthorLabel(field.createdBy, emailByUserId, {
              isSystem: field.createdBy === "system",
            })}
          />
          <SchemaDetailItem
            label={tDetail("lastModifiedBy")}
            value={formatAuthorLabel(field.updatedBy, emailByUserId, {
              isSystem: field.updatedBy === "system",
            })}
          />
          <ModifyFieldApiNameForm
            schemaId={objectId}
            fieldApiName={field.apiName}
            initialApiName={field.apiName}
            modifiable={canEditApiName}
          />
          <SchemaDetailItem label={tDetail("created")} value={formatSchemaDate(field.createdAt)} />
          <SchemaDetailItem label={tDetail("lastModified")} value={formatSchemaDate(field.updatedAt)} />
          <SchemaDetailItem
            label={tDetail("type")}
            value={
              isUserModifiableField(field) ? (
                <ModifySchemaFieldTypeControl
                  schemaId={objectId}
                  fieldApiName={field.apiName}
                  currentType={field.type}
                  maxLength={field.maxLength}
                />
              ) : (
                localizedFieldTypeDisplay(field.type, field.maxLength, tFieldTypes)
              )
            }
          />
          <SchemaDetailItem
            label={tDetail("required")}
            value={field.required ? tDetail("yes") : tDetail("no")}
          />
          <SchemaDetailItem
            label={tDetail("showInLayout")}
            value={
              <FieldLayoutVisibilityToggle
                schemaId={objectId}
                fieldApiName={field.apiName}
                fieldName={field.name}
                required={field.required === true}
                initialHiddenFromLayout={field.hiddenFromLayout === true}
              />
            }
          />
          {field.lookup ? (
            <>
              <SchemaDetailItem
                label={tDetail("relatedObject")}
                value={lookupTarget ?? field.lookup.targetSchemaId}
              />
              <SchemaDetailItem
                label={tDetail("relationship")}
                value={
                  field.lookup.cardinality === "many"
                    ? tCreateForm("manyRelated")
                    : tCreateForm("oneRelated")
                }
              />
            </>
          ) : null}
        </SchemaDetailGrid>
      </section>

      {canEditSelectFieldOptions(field) ? (
        <ModifySelectFieldOptions schemaId={objectId} field={field} />
      ) : null}

      {canEditCurrencyFieldConfig(field) ? (
        <ModifyCurrencyFieldConfig
          schemaId={objectId}
          field={field}
          workspaceDefaultCurrency={workspaceDefaultCurrency}
        />
      ) : null}

      {isUserDeletableField(field) ? (
        <DeleteSchemaFieldPanel
          schemaId={objectId}
          fieldApiName={field.apiName}
          fieldName={field.name}
          objectName={schema.name}
        />
      ) : null}
    </WorkspaceSettingsPageShell>
  );
}
