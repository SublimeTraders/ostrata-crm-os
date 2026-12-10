"use client";

import { Link } from "@/i18n/navigation";
import { SearchIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";

import {
  ADMIN_TABLE_FRAME,
  ADMIN_TOOLBAR_ACTION_BUTTON,
} from "@/components/admin/admin-table-styles";
import { CreateCustomObjectDialog } from "@/components/workspace/create-custom-object-dialog";
import { useSetupGuide } from "@/components/setup-guide/setup-guide-provider";
import { WorkspaceObjectRowActions } from "@/components/workspace/workspace-object-row-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

export type WorkspaceObjectRow = {
  id: string;
  name: string;
  apiName: string;
  objectType: "standard" | "custom";
  fieldCount: number;
  lastModified: string;
  deletable: boolean;
  recordCount: number;
};

type WorkspaceObjectsSectionProps = {
  schemas: WorkspaceObjectRow[];
  initialError?: string | null;
};

function matchesObjectSearch(schema: WorkspaceObjectRow, query: string): boolean {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return true;
  }

  return (
    schema.name.toLowerCase().includes(normalized) ||
    schema.apiName.toLowerCase().includes(normalized) ||
    schema.objectType.toLowerCase().includes(normalized) ||
    String(schema.fieldCount).includes(normalized) ||
    schema.lastModified.toLowerCase().includes(normalized)
  );
}

export function WorkspaceObjectsSection({
  schemas,
  initialError,
}: WorkspaceObjectsSectionProps) {
  const t = useTranslations("configure.objectsSection");
  const { tourActive, activeStep, setTourPhase } = useSetupGuide();
  const guideCreateObject = tourActive && activeStep?.id === "create-object";
  const [createOpen, setCreateOpen] = React.useState(Boolean(initialError));
  const [searchQuery, setSearchQuery] = React.useState("");
  const searchInputId = React.useId();

  function openCreateDialog() {
    setCreateOpen(true);
    if (guideCreateObject) {
      setTourPhase("name-in-dialog");
    }
  }
  const filteredSchemas = React.useMemo(
    () => schemas.filter((schema) => matchesObjectSearch(schema, searchQuery)),
    [schemas, searchQuery],
  );

  const isSearching = searchQuery.trim().length > 0;

  const heading = (() => {
    if (schemas.length === 0) {
      return t("noObjectsYet");
    }

    if (isSearching) {
      if (filteredSchemas.length === 0) {
        return t("noMatchingObjects");
      }

      return t("filteredCount", { filtered: filteredSchemas.length, total: schemas.length });
    }

    return t("objectCount", { count: schemas.length });
  })();

  return (
    <>
      <section className="platform-admin-section" aria-labelledby="objects-list-heading">
        <div className="flex flex-wrap items-center justify-between gap-[length:var(--space-4)]">
          <h2
            id="objects-list-heading"
            className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
          >
            {heading}
          </h2>
          <div className="flex flex-wrap items-center justify-end gap-[length:var(--space-3)]">
            {schemas.length > 0 ? (
              <div className="relative w-full min-w-[12rem] sm:w-[16rem]">
                <SearchIcon
                  className="pointer-events-none absolute top-1/2 left-[length:var(--space-3)] size-4 -translate-y-1/2 text-[var(--fg-4)]"
                  aria-hidden
                />
                <Input
                  id={searchInputId}
                  type="search"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder={t("searchPlaceholder")}
                  aria-label={t("searchAriaLabel")}
                  className="h-9 w-full border-[var(--border-1)] bg-[var(--surface-2)] pr-[length:var(--space-3)] pl-9 text-[length:var(--text-sm)]"
                />
              </div>
            ) : null}
            <Button
              type="button"
              className={ADMIN_TOOLBAR_ACTION_BUTTON}
              onClick={openCreateDialog}
              data-setup-guide={
                !createOpen && guideCreateObject ? "create-object--open-create" : undefined
              }
            >
              {t("createObject")}
            </Button>
          </div>
        </div>

        {schemas.length === 0 ? (
          <p className="max-w-[length:var(--measure)] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
            {t("emptyHint")}
          </p>
        ) : (
          <Table className={cn(ADMIN_TABLE_FRAME)}>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>{t("columns.name")}</TableHead>
                <TableHead className="w-[140px]">{t("columns.apiName")}</TableHead>
                <TableHead className="w-[120px]">{t("columns.type")}</TableHead>
                <TableHead className="w-[80px] text-center">{t("columns.fields")}</TableHead>
                <TableHead className="w-[140px]">{t("columns.lastModified")}</TableHead>
                <TableHead className="w-[52px] text-right">
                  <span className="sr-only">{t("columns.actions")}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredSchemas.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell
                    colSpan={6}
                    className="py-[length:var(--space-6)] text-center text-[length:var(--text-sm)] text-[var(--fg-3)]"
                  >
                    {t("noSearchResults")}
                  </TableCell>
                </TableRow>
              ) : (
                filteredSchemas.map((schema) => (
                  <TableRow key={schema.id} className="group">
                  <TableCell>
                    <Link
                      href={{
                        pathname: "/dashboard/objects/[id]",
                        params: { id: schema.id },
                      }}
                      className="font-medium text-[var(--fg-1)] underline-offset-2 hover:text-[var(--accent)] hover:underline"
                    >
                      {schema.name}
                    </Link>
                  </TableCell>
                  <TableCell className="font-mono text-[length:var(--text-xs)] text-[var(--fg-2)]">
                    {schema.apiName}
                  </TableCell>
                  <TableCell className="font-mono text-[length:var(--text-xs)] uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
                    {schema.objectType === "standard" ? t("typeStandard") : t("typeCustom")}
                  </TableCell>
                  <TableCell className="text-center font-mono text-[length:var(--text-sm)] tabular-nums text-[var(--fg-2)]">
                    {schema.fieldCount}
                  </TableCell>
                  <TableCell className="whitespace-nowrap font-mono text-[length:var(--text-xs)] tabular-nums text-[var(--fg-3)]">
                    {schema.lastModified}
                  </TableCell>
                  <TableCell className="text-right">
                    <WorkspaceObjectRowActions
                      schemaId={schema.id}
                      name={schema.name}
                      deletable={schema.deletable}
                      recordCount={schema.recordCount}
                    />
                  </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        )}
      </section>

      <CreateCustomObjectDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        initialError={initialError}
      />
    </>
  );
}
