"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";

import { ADMIN_TABLE_FRAME } from "@/components/admin/admin-table-styles";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatSchemaDate } from "@/lib/workspace/format-schema-date";
import type { WebFormSubmissionListItem } from "@/lib/workspace/web-forms";

type WebFormSubmissionsSectionProps = {
  formId: string;
  schemaId: string;
  submissions: WebFormSubmissionListItem[];
};

export function WebFormSubmissionsSection({
  schemaId,
  submissions,
}: WebFormSubmissionsSectionProps) {
  const t = useTranslations("configure.formsSubmissionsSection");
  const heading =
    submissions.length === 0 ? t("emptyHeading") : t("count", { count: submissions.length });

  return (
    <section className="platform-admin-section" aria-labelledby="submissions-heading">
      <h2
        id="submissions-heading"
        className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
      >
        {heading}
      </h2>

      <div className={`${ADMIN_TABLE_FRAME} mt-[length:var(--space-4)]`}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("record")}</TableHead>
              <TableHead>{t("submitted")}</TableHead>
              <TableHead className="text-right">{t("actions")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {submissions.length === 0 ? (
              <TableRow>
                <TableCell colSpan={3} className="text-[var(--fg-3)]">
                  {t("emptyHint")}
                </TableCell>
              </TableRow>
            ) : (
              submissions.map((submission) => (
                <TableRow key={submission.id}>
                  <TableCell className="font-medium text-[var(--fg-1)]">
                    {submission.recordName}
                  </TableCell>
                  <TableCell className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
                    {formatSchemaDate(submission.submittedAt)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Link
                      href={`/dashboard/operations?schemaId=${encodeURIComponent(schemaId)}&recordId=${encodeURIComponent(submission.recordId)}`}
                      className="text-[length:var(--text-sm)] text-[var(--accent)] hover:underline"
                    >
                      {t("openRecord")}
                    </Link>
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
