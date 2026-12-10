import { Link } from "@/i18n/navigation";
import { getLocale, getTranslations } from "next-intl/server";

import { AdminServerError } from "@/components/admin/admin-server-error";
import { ADMIN_TABLE_FRAME } from "@/components/admin/admin-table-styles";
import { CreateSchemaFieldForm } from "@/components/workspace/create-schema-field-form";
import { WorkspaceSettingsPageHeader } from "@/components/workspace/workspace-settings-page-header";
import { WorkspaceSettingsPageShell } from "@/components/workspace/workspace-settings-page-shell";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { AppLocale } from "@/i18n/config";
import { createClient } from "@/lib/supabase/server";
import { listCustomObjectSchemasEnsuringDefaults } from "@/lib/workspace/custom-object-schemas";
import { fieldTypeLabel } from "@/lib/workspace/field-types";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";
import {
  getLocalizedSchemaFieldName,
  getLocalizedSchemaObjectName,
} from "@/lib/workspace/schema-label-locale";
import { getWorkspaceDefaultCurrency } from "@/lib/workspace/workspace-settings";
import { cn } from "@/lib/utils";

export const metadata = {
  title: "Fields — Setup",
};

export const dynamic = "force-dynamic";

export default async function WorkspaceFieldsPage({
  searchParams,
}: {
  searchParams: Promise<{ guide?: string; schema?: string }>;
}) {
  const [t, tEyebrow, tFields, tCommon, locale, params] = await Promise.all([
    getTranslations("configure.pages.fields"),
    getTranslations("configure.eyebrows"),
    getTranslations("configure.fieldsPage"),
    getTranslations("common"),
    getLocale(),
    searchParams,
  ]);
  const guideCreateField = params.guide === "create-field";
  const guideSchemaId = params.schema?.trim() || null;
  const appLocale = locale as AppLocale;
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const { data: schemas, error } = await listCustomObjectSchemasEnsuringDefaults(
    supabase,
    membership.organizationId,
  );

  if (error) {
    console.error("[dashboard/fields] custom_object_schemas", error);
  }

  const totalFields = schemas.reduce((sum, schema) => sum + schema.fields.length, 0);
  const lookupTargets = schemas.map((schema) => ({
    id: schema.id,
    name: getLocalizedSchemaObjectName(appLocale, schema.apiName, schema.name),
  }));
  const workspaceDefaultCurrency = await getWorkspaceDefaultCurrency(
    supabase,
    membership.organizationId,
  );

  return (
    <WorkspaceSettingsPageShell>
      <WorkspaceSettingsPageHeader
        eyebrow={tEyebrow("dataModel")}
        title={t("title")}
        description={t("description")}
      />

      {error ? (
        <AdminServerError
          title={tFields("loadError.title")}
          message={error}
          hint={tFields("loadError.hint")}
        />
      ) : schemas.length === 0 ? (
        <section className="platform-admin-section">
          <p className="max-w-[length:var(--measure)] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
            {tFields.rich("emptyNoSchemas", {
              objectsLink: (chunks) => (
                <Link
                  href="/dashboard/objects"
                  className="font-medium text-[var(--accent)] underline-offset-2 hover:underline"
                >
                  {chunks}
                </Link>
              ),
            })}
          </p>
        </section>
      ) : (
        <>
          {schemas.map((schema, index) => {
            const schemaLabel = getLocalizedSchemaObjectName(
              appLocale,
              schema.apiName,
              schema.name,
            );
            const isGuideTarget =
              guideCreateField &&
              (guideSchemaId
                ? schema.id === guideSchemaId
                : index === 0);
            return (
              <section
                key={schema.id}
                className="platform-admin-section"
                aria-labelledby={`fields-${schema.id}-heading`}
              >
                <h2
                  id={`fields-${schema.id}-heading`}
                  className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
                >
                  <Link
                    href={{ pathname: "/dashboard/objects/[id]", params: { id: schema.id } }}
                    className="text-[var(--fg-3)] underline-offset-2 hover:text-[var(--fg-1)] hover:underline"
                  >
                    {schemaLabel}
                  </Link>
                  <span className="ml-[length:var(--space-3)] font-mono font-normal tabular-nums text-[var(--fg-4)]">
                    {tFields("fieldCountOnObject", { count: schema.fields.length })}
                  </span>
                </h2>

                <CreateSchemaFieldForm
                  schemaId={schema.id}
                  objectName={schemaLabel}
                  lookupTargets={lookupTargets}
                  workspaceDefaultCurrency={workspaceDefaultCurrency}
                  autoOpenGuide={isGuideTarget}
                />

                {schema.fields.length === 0 ? (
                  <p className="mt-[length:var(--space-4)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
                    {tFields("emptyNoFieldsOnObject")}
                  </p>
                ) : (
                  <Table className={cn(ADMIN_TABLE_FRAME, "mt-[length:var(--space-4)]")}>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead>{tFields("columns.field")}</TableHead>
                        <TableHead className="w-[160px]">{tFields("columns.type")}</TableHead>
                        <TableHead className="w-[100px] text-center">
                          {tFields("columns.required")}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {schema.fields.map((field) => (
                        <TableRow key={`${schema.id}-${field.apiName}`}>
                          <TableCell>
                            <Link
                              href={{
                                pathname: "/dashboard/fields/[objectId]/[fieldApiName]",
                                params: {
                                  objectId: schema.id,
                                  fieldApiName: field.apiName,
                                },
                              }}
                              className="font-medium text-[var(--fg-1)] underline-offset-2 hover:text-[var(--accent)] hover:underline"
                            >
                              {getLocalizedSchemaFieldName(
                                appLocale,
                                schema.apiName,
                                field.apiName,
                                field.name,
                              )}
                            </Link>
                          </TableCell>
                          <TableCell className="text-[length:var(--text-sm)] text-[var(--fg-2)]">
                            {fieldTypeLabel(field.type)}
                          </TableCell>
                          <TableCell className="text-center text-[length:var(--text-sm)] text-[var(--fg-3)]">
                            {field.required ? tCommon("yes") : "—"}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </section>
            );
          })}

          {totalFields > 0 ? (
            <p className="text-[length:var(--text-xs)] text-[var(--fg-4)]">
              {tFields("totalSummary", {
                fieldCount: totalFields,
                objectCount: schemas.length,
              })}
            </p>
          ) : null}
        </>
      )}
    </WorkspaceSettingsPageShell>
  );
}
