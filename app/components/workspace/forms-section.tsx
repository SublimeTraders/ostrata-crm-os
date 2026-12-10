"use client";

import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";

import {
  ADMIN_TABLE_FRAME,
  ADMIN_TOOLBAR_ACTION_BUTTON,
} from "@/components/admin/admin-table-styles";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatSchemaDate } from "@/lib/workspace/format-schema-date";
import type { WebFormListItem } from "@/lib/workspace/web-forms";
import { cn } from "@/lib/utils";

type FormsSectionProps = {
  forms: WebFormListItem[];
};

export function FormsSection({ forms }: FormsSectionProps) {
  const t = useTranslations("configure.formsSection");
  const heading = forms.length === 0 ? t("noFormsYet") : t("formCount", { count: forms.length });

  return (
    <section className="platform-admin-section" aria-labelledby="forms-list-heading">
      <div className="flex flex-wrap items-center justify-between gap-[length:var(--space-4)]">
        <h2
          id="forms-list-heading"
          className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
        >
          {heading}
        </h2>
        <Button asChild className={ADMIN_TOOLBAR_ACTION_BUTTON}>
          <Link href="/dashboard/forms/new">{t("newForm")}</Link>
        </Button>
      </div>

      <div className={ADMIN_TABLE_FRAME}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("columns.name")}</TableHead>
              <TableHead>{t("columns.object")}</TableHead>
              <TableHead>{t("columns.status")}</TableHead>
              <TableHead>{t("columns.submissions")}</TableHead>
              <TableHead>{t("columns.updated")}</TableHead>
              <TableHead className="text-right">{t("columns.actions")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {forms.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-[var(--fg-3)]">
                  {t("emptyHint")}
                </TableCell>
              </TableRow>
            ) : (
              forms.map((form) => (
                <TableRow key={form.id}>
                  <TableCell>
                    <span className="font-medium text-[var(--fg-1)]">{form.name}</span>
                  </TableCell>
                  <TableCell>{form.schemaName}</TableCell>
                  <TableCell>
                    <span
                      className={cn(
                        "inline-flex rounded-[length:var(--radius-sm)] px-[length:var(--space-2)] py-[length:var(--space-1)] text-[length:var(--text-2xs)] font-medium uppercase tracking-wide",
                        form.status === "published"
                          ? "bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-[var(--success)]"
                          : "bg-[color-mix(in_srgb,var(--fg-3)_12%,transparent)] text-[var(--fg-3)]",
                      )}
                    >
                      {form.status === "published" ? t("status.published") : t("status.draft")}
                    </span>
                  </TableCell>
                  <TableCell>{form.submissionCount}</TableCell>
                  <TableCell className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
                    {formatSchemaDate(form.updatedAt)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button asChild variant="outline" size="sm">
                      <Link
                        href={{ pathname: "/dashboard/forms/[formId]", params: { formId: form.id } }}
                      >
                        {t("edit")}
                      </Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}
