"use client";

import { useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { useLocale } from "next-intl";

import {
  formatFieldValueForDisplay,
  formatRecordRelativeTime,
  getLookupDisplayName,
  getLookupTargetSchemaId,
  stringifyFieldValue,
} from "@/lib/operations/record-display";
import type { AppLocale } from "@/i18n/config";
import { resolveLookupTargetSchemaId } from "@/lib/operations/resolve-lookup-target";
import {
  isStandardViewSystemAuthorFilterApi,
  isStandardViewSystemDateFilterApi,
  isStandardViewSystemFilterApi,
  STANDARD_VIEW_SYSTEM_FILTER_API,
} from "@/lib/standard-views/system-filter-fields";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";
import {
  clampAiScore,
  isAiScoreFieldType,
} from "@/lib/workspace/ai-field";
import {
  formatAddressParts,
  isAddressFieldType,
  readAddressParts,
} from "@/lib/workspace/address-field";
import { getCountryLabel, isCountryFieldType } from "@/lib/workspace/country-field";
import {
  getSelectOptionsForField,
  isPicklistFieldType,
} from "@/lib/workspace/select-field";
import { cn } from "@/lib/utils";
import { StandardViewEditableCell } from "@/components/standard-views/standard-view-editable-cell";
import type { StandardViewCellCommitHandle } from "@/components/standard-views/standard-view-editable-cell";

function scoreFillClass(score: number): string {
  if (score < 35) return "pilot-ai-score-bar-fill--low";
  if (score < 70) return "pilot-ai-score-bar-fill--mid";
  return "pilot-ai-score-bar-fill--high";
}

function parseScoreFromRecord(
  record: PilotRecordListItem,
  apiName: string,
): number | null {
  const raw = record.customData[apiName];
  if (raw == null || raw === "") return null;
  const n = typeof raw === "number" ? raw : Number.parseFloat(String(raw));
  if (!Number.isFinite(n)) return null;
  return clampAiScore(Math.round(n));
}

function looksLikeRecordId(value: string): boolean {
  const trimmed = value.trim();
  return (
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      trimmed,
    ) || /^[0-9a-f]{32}$/i.test(trimmed)
  );
}

function picklistLabel(field: SchemaFieldDefinition, raw: string): string {
  const options = getSelectOptionsForField(field);
  const byApi = options.find(
    (option) => option.apiName.toLowerCase() === raw.toLowerCase(),
  );
  if (byApi) return byApi.label;
  const byLabel = options.find(
    (option) => option.label.toLowerCase() === raw.toLowerCase(),
  );
  if (byLabel) return byLabel.label;
  if (isCountryFieldType(field.type)) {
    return getCountryLabel(raw) ?? raw;
  }
  return raw;
}

function authorDisplayName(
  record: PilotRecordListItem,
  apiName: string,
  locale: AppLocale = "en",
): string {
  const systemLabel = locale === "fr" ? "Système" : "System";
  if (apiName === STANDARD_VIEW_SYSTEM_FILTER_API.createdBy) {
    return record.createdByLabel?.trim() || record.createdBy?.trim() || systemLabel;
  }
  if (apiName === STANDARD_VIEW_SYSTEM_FILTER_API.updatedBy) {
    return record.updatedByLabel?.trim() || record.updatedBy?.trim() || systemLabel;
  }
  return systemLabel;
}

function initialsFromLabel(label: string): string {
  const parts = label.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 1).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
}

function TitlePill({ children }: { children: string }) {
  if (children === "—") return children;
  return (
    <span
      className="inline-flex max-w-full min-w-0 items-center rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] px-[length:var(--space-2)] py-0.5 text-[length:var(--text-sm)] text-[var(--fg-1)]"
      title={children}
    >
      <span className="min-w-0 truncate">{children}</span>
    </span>
  );
}

function AuthorCell({ label }: { label: string }) {
  return (
    <span className="inline-flex max-w-full items-center gap-[length:var(--space-2)]">
      <span
        className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-[var(--surface-3)] text-[length:var(--text-2xs)] font-semibold text-[var(--fg-2)]"
        aria-hidden
      >
        {initialsFromLabel(label)}
      </span>
      <span className="truncate">{label}</span>
    </span>
  );
}

export function StandardViewAiScoreBar({
  score,
  label,
  className,
}: {
  score: number | null;
  label?: string;
  className?: string;
}) {
  const value = score ?? 0;
  return (
    <div
      className={cn("pilot-ai-score-bar min-w-[4.5rem] max-w-[7rem]", className)}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={score ?? 0}
      aria-label={label}
    >
      <div
        className={cn("pilot-ai-score-bar-fill", scoreFillClass(value))}
        style={{ width: `${clampAiScore(value)}%` }}
      />
      <span className="pilot-ai-score-bar-label">{score != null ? score : "—"}</span>
    </div>
  );
}

export function formatCellValue(
  record: PilotRecordListItem,
  apiName: string,
  field: SchemaFieldDefinition | undefined,
  locale: AppLocale = "en",
): string {
  if (apiName === "name") return record.name || "—";

  if (isStandardViewSystemDateFilterApi(apiName)) {
    const iso =
      apiName === STANDARD_VIEW_SYSTEM_FILTER_API.createdAt
        ? record.createdAt
        : record.updatedAt;
    const relative = formatRecordRelativeTime(iso, locale);
    return relative || "—";
  }

  if (isStandardViewSystemAuthorFilterApi(apiName)) {
    return authorDisplayName(record, apiName, locale);
  }

  if (field && isAiScoreFieldType(field.type)) {
    const score = parseScoreFromRecord(record, apiName);
    return score != null ? String(score) : "—";
  }

  if (field?.type === "lookup") {
    const display = getLookupDisplayName(record.customData, apiName);
    if (display.trim()) return display.trim();
    const raw = record.customData[apiName];
    if (typeof raw === "object" && raw !== null && "name" in raw) {
      const name = String((raw as { name?: unknown }).name ?? "").trim();
      if (name) return name;
    }
    if (typeof raw === "object" && raw !== null && "label" in raw) {
      const label = String((raw as { label?: unknown }).label ?? "").trim();
      if (label) return label;
    }
    const asString = stringifyFieldValue(raw).trim();
    if (!asString || looksLikeRecordId(asString)) return "—";
    return asString;
  }

  if (field && isAddressFieldType(field.type)) {
    const stringData: Record<string, string> = {};
    for (const [key, value] of Object.entries(record.customData)) {
      stringData[key] = stringifyFieldValue(value);
    }
    const formatted = formatAddressParts(readAddressParts(apiName, stringData));
    return formatted || "—";
  }

  const raw = record.customData[apiName];
  if (raw == null || raw === "") return "—";

  if (typeof raw === "object" && raw !== null && "label" in raw) {
    return String((raw as { label?: unknown }).label ?? "—") || "—";
  }
  if (typeof raw === "object" && raw !== null && "name" in raw) {
    return String((raw as { name?: unknown }).name ?? "—") || "—";
  }

  if (field && isPicklistFieldType(field.type)) {
    const stored = stringifyFieldValue(raw).trim();
    if (!stored) return "—";
    const parts = stored
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length === 0) return "—";
    return parts.map((part) => picklistLabel(field, part)).join(", ");
  }

  if (field) {
    const formatted = formatFieldValueForDisplay(field, raw, undefined, locale);
    return formatted || "—";
  }

  return stringifyFieldValue(raw) || "—";
}

export function getLookupRecordId(
  record: PilotRecordListItem,
  apiName: string,
): string | null {
  const raw = record.customData[apiName];
  if (typeof raw === "string" && raw.trim()) return raw.trim();
  if (typeof raw === "object" && raw !== null && "id" in raw) {
    const id = String((raw as { id?: unknown }).id ?? "").trim();
    return id || null;
  }
  return null;
}

export function renderCellValue(
  record: PilotRecordListItem,
  apiName: string,
  field: SchemaFieldDefinition | undefined,
  options?: {
    schemas?: CustomObjectSchemaListItem[];
    resolveLookupHref?: (targetSchemaId: string, recordId: string) => string | null;
    locale?: AppLocale;
  },
): ReactNode {
  const locale = options?.locale ?? "en";
  if (apiName === "name") {
    return <TitlePill>{formatCellValue(record, apiName, field, locale)}</TitlePill>;
  }

  if (isStandardViewSystemAuthorFilterApi(apiName)) {
    return <AuthorCell label={authorDisplayName(record, apiName, locale)} />;
  }

  if (isStandardViewSystemDateFilterApi(apiName)) {
    return formatCellValue(record, apiName, field, locale);
  }

  if (field && isAiScoreFieldType(field.type)) {
    return (
      <StandardViewAiScoreBar
        score={parseScoreFromRecord(record, apiName)}
        label={field.name}
      />
    );
  }

  if (field?.type === "lookup" && options?.resolveLookupHref && options.schemas) {
    const label = formatCellValue(record, apiName, field, locale);
    const targetId = getLookupRecordId(record, apiName);
    const targetSchemaId =
      getLookupTargetSchemaId(
        record.customData,
        apiName,
        resolveLookupTargetSchemaId(field, options.schemas),
      ) ?? resolveLookupTargetSchemaId(field, options.schemas);
    if (label !== "—" && targetId && targetSchemaId) {
      const href = options.resolveLookupHref(targetSchemaId, targetId);
      if (href) {
        return (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--accent)] underline-offset-2 hover:underline"
            onClick={(event) => event.stopPropagation()}
          >
            {label}
          </a>
        );
      }
    }
  }

  return formatCellValue(record, apiName, field, locale);
}

export function StandardViewList({
  records,
  columns,
  fieldByApi,
  schemas,
  resolveLookupHref,
  sortField,
  sortDir,
  onSort,
  onSelect,
  canUpdate = false,
  fieldEdit,
  onFieldChange,
  emptyLabel,
  renderRowActions,
}: {
  records: PilotRecordListItem[];
  columns: string[];
  fieldByApi: Map<string, SchemaFieldDefinition>;
  schemas?: CustomObjectSchemaListItem[];
  resolveLookupHref?: (targetSchemaId: string, recordId: string) => string | null;
  sortField: string | null;
  sortDir: "asc" | "desc";
  onSort: (fieldApiName: string) => void;
  onSelect: (id: string) => void;
  canUpdate?: boolean;
  /** Per-field edit flags from permission profile (apiName → canEdit). */
  fieldEdit?: Record<string, boolean>;
  onFieldChange?: (
    recordId: string,
    values: Record<string, string>,
  ) => Promise<boolean>;
  emptyLabel: string;
  renderRowActions?: (record: PilotRecordListItem) => ReactNode;
}) {
  const locale = useLocale() as AppLocale;
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const activeCommitRef = useRef<StandardViewCellCommitHandle | null>(null);

  async function beginEdit(cellKey: string) {
    if (editingKey && editingKey !== cellKey && activeCommitRef.current) {
      const ok = await activeCommitRef.current.commit();
      if (!ok) return;
    }
    setEditingKey(cellKey);
  }

  if (records.length === 0) {
    return (
      <p className="py-[length:var(--space-8)] text-center text-[length:var(--text-sm)] text-[var(--fg-3)]">
        {emptyLabel}
      </p>
    );
  }

  return (
    <div className="max-w-full overflow-x-auto overscroll-x-contain rounded-[var(--radius-md)] border border-[var(--border-1)]">
      <table className="min-w-full border-collapse text-left text-[length:var(--text-sm)]">
        <thead className="bg-[var(--surface-2)] text-[var(--fg-3)]">
          <tr>
            {columns.map((col) => {
              const active = sortField === col;
              return (
                <th
                  key={col}
                  className="whitespace-nowrap px-[length:var(--space-3)] py-[length:var(--space-2)] font-medium"
                >
                  <button
                    type="button"
                    className={cn(
                      "inline-flex items-center gap-1 hover:text-[var(--fg-1)]",
                      active && "text-[var(--fg-1)]",
                    )}
                    onClick={() => onSort(col)}
                  >
                    {fieldByApi.get(col)?.name ?? col}
                    {active ? (
                      sortDir === "asc" ? (
                        <ArrowUp className="size-3.5" aria-hidden />
                      ) : (
                        <ArrowDown className="size-3.5" aria-hidden />
                      )
                    ) : (
                      <ArrowUpDown className="size-3.5 opacity-40" aria-hidden />
                    )}
                  </button>
                </th>
              );
            })}
            {renderRowActions ? (
              <th className="w-[length:2.75rem] px-[length:var(--space-2)] py-[length:var(--space-2)]">
                <span className="sr-only">Actions</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {records.map((record) => (
            <tr
              key={record.id}
              className="cursor-pointer border-t border-[var(--border-1)] hover:bg-[var(--surface-2)]"
              onClick={() => onSelect(record.id)}
            >
              {columns.map((col) => {
                const field = fieldByApi.get(col);
                const isScore = field ? isAiScoreFieldType(field.type) : false;
                const isRich =
                  col === "name" ||
                  isStandardViewSystemFilterApi(col) ||
                  (field != null && isAddressFieldType(field.type));
                const cellKey = `${record.id}:${col}`;
                const display = renderCellValue(record, col, field, {
                  schemas,
                  resolveLookupHref,
                  locale,
                });
                return (
                  <td
                    key={col}
                    className={cn(
                      "px-[length:var(--space-3)] py-[length:var(--space-2)] text-[var(--fg-1)]",
                      isScore
                        ? "min-w-[5.5rem] whitespace-nowrap"
                        : isRich
                          ? "max-w-[16rem]"
                          : "max-w-[16rem]",
                    )}
                  >
                    {onFieldChange ? (
                      <StandardViewEditableCell
                        record={record}
                        apiName={col}
                        field={field}
                        schemas={schemas}
                        canUpdate={canUpdate}
                        canEditField={fieldEdit?.[col] !== false}
                        isEditing={editingKey === cellKey}
                        onStartEdit={() => {
                          void beginEdit(cellKey);
                        }}
                        onStopEdit={() =>
                          setEditingKey((prev) => (prev === cellKey ? null : prev))
                        }
                        onSave={(values) => onFieldChange(record.id, values)}
                        onRegisterCommit={(handle) => {
                          activeCommitRef.current = handle;
                        }}
                        display={display}
                      />
                    ) : (
                      <div className="truncate">{display}</div>
                    )}
                  </td>
                );
              })}
              {renderRowActions ? (
                <td
                  className="w-[length:2.75rem] px-[length:var(--space-2)] py-[length:var(--space-2)] text-right"
                  onClick={(event) => event.stopPropagation()}
                >
                  {renderRowActions(record)}
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
