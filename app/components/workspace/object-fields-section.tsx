"use client";

import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";
import { ChevronDown, ChevronUp, GripVertical } from "lucide-react";

import { reorderObjectSchemaFieldsAction } from "@/app/[locale]/dashboard/(configure)/actions";
import { ADMIN_TABLE_FRAME } from "@/components/admin/admin-table-styles";
import { CreateSchemaFieldForm } from "@/components/workspace/create-schema-field-form";
import { FieldLayoutVisibilityToggle } from "@/components/workspace/field-layout-visibility-toggle";
import { ModifySchemaFieldTypeControl } from "@/components/workspace/delete-schema-field-panel";
import { ObjectFieldRowActions } from "@/components/workspace/object-field-row-actions";
import { InfoHint } from "@/components/ui/info-hint";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

export type ObjectFieldRow = {
  apiName: string;
  name: string;
  typeLabel: string;
  modifiableType: boolean;
  fieldType: string;
  maxLength: number | null;
  required: boolean;
  hiddenFromLayout: boolean;
  createdByLabel: string;
  createdAt: string;
  modifiedAt: string;
  deletable: boolean;
};

type LookupTarget = { id: string; name: string };

type ObjectFieldsSectionProps = {
  schemaId: string;
  objectName: string;
  lookupTargets: LookupTarget[];
  workspaceDefaultCurrency: string;
  fields: ObjectFieldRow[];
  /** Setup guide: open create-field form and attach coachmark anchor. */
  guideCreateField?: boolean;
};

function matchesFieldSearch(field: ObjectFieldRow, query: string): boolean {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return true;
  }

  return (
    field.name.toLowerCase().includes(normalized) ||
    field.apiName.toLowerCase().includes(normalized) ||
    field.typeLabel.toLowerCase().includes(normalized) ||
    field.createdByLabel.toLowerCase().includes(normalized) ||
    field.createdAt.toLowerCase().includes(normalized) ||
    field.modifiedAt.toLowerCase().includes(normalized)
  );
}

function reorderFields(
  fields: ObjectFieldRow[],
  dragApiName: string,
  dropApiName: string,
): ObjectFieldRow[] {
  const fromIndex = fields.findIndex((field) => field.apiName === dragApiName);
  const toIndex = fields.findIndex((field) => field.apiName === dropApiName);
  if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) {
    return fields;
  }

  const next = [...fields];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved!);
  return next;
}

export function ObjectFieldsSection({
  schemaId,
  objectName,
  lookupTargets,
  workspaceDefaultCurrency,
  fields,
  guideCreateField = false,
}: ObjectFieldsSectionProps) {
  const t = useTranslations("configure.fieldsPage.createForm");
  const tLayout = useTranslations("configure.fieldsPage.layoutVisibility");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [orderedFields, setOrderedFields] = React.useState(fields);
  const [dragApiName, setDragApiName] = React.useState<string | null>(null);
  const [reorderError, setReorderError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const fieldsKey = fields.map((field) => field.apiName).join("\0");
  const [prevFieldsKey, setPrevFieldsKey] = React.useState(fieldsKey);
  if (fieldsKey !== prevFieldsKey) {
    setPrevFieldsKey(fieldsKey);
    setOrderedFields(fields);
  }

  const filteredFields = React.useMemo(
    () => orderedFields.filter((field) => matchesFieldSearch(field, searchQuery)),
    [orderedFields, searchQuery],
  );

  const isSearching = searchQuery.trim().length > 0;
  const canReorder = orderedFields.length > 1 && !isSearching && !pending;

  const fieldsHeadingSuffix = (() => {
    if (fields.length === 0) {
      return t("noFieldsYet");
    }

    if (isSearching && filteredFields.length === 0) {
      return t("noMatchingFields");
    }

    if (isSearching) {
      return `${filteredFields.length} of ${fields.length}`;
    }

    return String(fields.length);
  })();

  function persistFieldOrder(nextFields: ObjectFieldRow[]) {
    const previousFields = orderedFields;
    setOrderedFields(nextFields);
    setReorderError(null);

    startTransition(async () => {
      const result = await reorderObjectSchemaFieldsAction({
        schemaId,
        orderedFieldApiNames: nextFields.map((field) => field.apiName),
      });

      if (!result.ok) {
        setOrderedFields(previousFields);
        setReorderError("Could not save field order. Try again.");
      }
    });
  }

  function moveField(dragApiName: string, dropApiName: string) {
    const nextFields = reorderFields(orderedFields, dragApiName, dropApiName);
    const unchanged = nextFields.every(
      (field, index) => field.apiName === orderedFields[index]?.apiName,
    );
    if (unchanged) {
      return;
    }
    persistFieldOrder(nextFields);
  }

  function moveFieldByStep(apiName: string, direction: -1 | 1) {
    const index = orderedFields.findIndex((field) => field.apiName === apiName);
    const target = orderedFields[index + direction];
    if (index < 0 || !target) {
      return;
    }
    moveField(apiName, target.apiName);
  }

  return (
    <section className="platform-admin-section" aria-labelledby="object-fields-heading">
      <CreateSchemaFieldForm
        schemaId={schemaId}
        objectName={objectName}
        lookupTargets={lookupTargets}
        workspaceDefaultCurrency={workspaceDefaultCurrency}
        afterCreate="object-detail"
        autoOpenGuide={guideCreateField}
        toolbar={{
          headingId: "object-fields-heading",
          label: t("fieldsLabel"),
          count: fields.length,
          headingSuffix: fieldsHeadingSuffix,
          searchQuery,
          onSearchChange: setSearchQuery,
          showSearch: fields.length > 0,
          hint:
            fields.length > 1 ? (
              <InfoHint label={t("fieldOrderHintLabel")}>{t("fieldOrderHint")}</InfoHint>
            ) : null,
        }}
      />

      {reorderError ? (
        <p className="mt-[length:var(--space-2)] text-[length:var(--text-sm)] text-[var(--danger)]">
          {reorderError}
        </p>
      ) : null}

      {isSearching ? (
        <p className="mt-[length:var(--space-2)] text-[length:var(--text-xs)] text-[var(--fg-4)]">
          Clear search to reorder fields.
        </p>
      ) : null}

      {fields.length === 0 ? (
        <p className="mt-[length:var(--space-4)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
          No fields on this object yet.
        </p>
      ) : (
        <Table className={cn(ADMIN_TABLE_FRAME, "mt-[length:var(--space-4)]")}>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-[52px]">
                <span className="sr-only">Reorder</span>
              </TableHead>
              <TableHead>Field</TableHead>
              <TableHead className="w-[120px]">API name</TableHead>
              <TableHead className="w-[160px]">Type</TableHead>
              <TableHead className="w-[120px]">{tLayout("columnLabel")}</TableHead>
              <TableHead className="w-[140px]">Created by</TableHead>
              <TableHead className="w-[120px]">Created</TableHead>
              <TableHead className="w-[120px]">Modified</TableHead>
              <TableHead className="w-[52px] text-right">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredFields.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={9}
                  className="py-[length:var(--space-6)] text-center text-[length:var(--text-sm)] text-[var(--fg-3)]"
                >
                  No fields match your search.
                </TableCell>
              </TableRow>
            ) : (
              filteredFields.map((field) => {
                const fieldIndex = orderedFields.findIndex(
                  (item) => item.apiName === field.apiName,
                );

                return (
                  <TableRow
                    key={field.apiName}
                    draggable={canReorder}
                    onDragStart={() => {
                      if (!canReorder) return;
                      setDragApiName(field.apiName);
                    }}
                    onDragOver={(event) => {
                      if (!canReorder) return;
                      event.preventDefault();
                    }}
                    onDrop={(event) => {
                      if (!canReorder || !dragApiName) return;
                      event.preventDefault();
                      moveField(dragApiName, field.apiName);
                      setDragApiName(null);
                    }}
                    onDragEnd={() => setDragApiName(null)}
                    className={cn(
                      dragApiName === field.apiName && "opacity-60",
                      canReorder && "cursor-grab active:cursor-grabbing",
                    )}
                  >
                    <TableCell className="align-middle">
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          className="inline-flex size-8 cursor-grab items-center justify-center rounded-[length:var(--radius-sm)] text-[var(--fg-3)] hover:bg-[var(--surface-1)] hover:text-[var(--fg-1)] active:cursor-grabbing"
                          aria-label={`Drag to reorder ${field.name}`}
                          disabled={!canReorder}
                        >
                          <GripVertical className="size-4" aria-hidden />
                        </button>
                        <div className="flex flex-col">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-7"
                            disabled={!canReorder || fieldIndex <= 0}
                            aria-label={`Move ${field.name} up`}
                            onClick={() => moveFieldByStep(field.apiName, -1)}
                          >
                            <ChevronUp className="size-4" aria-hidden />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-7"
                            disabled={!canReorder || fieldIndex >= orderedFields.length - 1}
                            aria-label={`Move ${field.name} down`}
                            onClick={() => moveFieldByStep(field.apiName, 1)}
                          >
                            <ChevronDown className="size-4" aria-hidden />
                          </Button>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Link
                        href={{
                          pathname: "/dashboard/fields/[objectId]/[fieldApiName]",
                          params: { objectId: schemaId, fieldApiName: field.apiName },
                        }}
                        className="font-medium text-[var(--fg-1)] underline-offset-2 hover:text-[var(--accent)] hover:underline"
                      >
                        {field.name}
                      </Link>
                    </TableCell>
                    <TableCell className="font-mono text-[length:var(--text-xs)] text-[var(--fg-2)]">
                      {field.apiName}
                    </TableCell>
                    <TableCell>
                      {field.modifiableType ? (
                        <ModifySchemaFieldTypeControl
                          schemaId={schemaId}
                          fieldApiName={field.apiName}
                          currentType={field.fieldType}
                          maxLength={field.maxLength}
                        />
                      ) : (
                        <span className="text-[length:var(--text-sm)] text-[var(--fg-2)]">
                          {field.typeLabel}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="align-middle">
                      <FieldLayoutVisibilityToggle
                        schemaId={schemaId}
                        fieldApiName={field.apiName}
                        fieldName={field.name}
                        required={field.required}
                        initialHiddenFromLayout={field.hiddenFromLayout}
                      />
                    </TableCell>
                    <TableCell className="text-[length:var(--text-sm)] text-[var(--fg-3)]">
                      {field.createdByLabel}
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-mono text-[length:var(--text-xs)] tabular-nums text-[var(--fg-3)]">
                      {field.createdAt}
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-mono text-[length:var(--text-xs)] tabular-nums text-[var(--fg-3)]">
                      {field.modifiedAt}
                    </TableCell>
                    <TableCell className="text-right">
                      <ObjectFieldRowActions
                        schemaId={schemaId}
                        objectName={objectName}
                        fieldApiName={field.apiName}
                        fieldName={field.name}
                        deletable={field.deletable}
                      />
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      )}
    </section>
  );
}
