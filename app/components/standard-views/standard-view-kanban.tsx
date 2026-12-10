"use client";

import { useMemo } from "react";
import { useLocale } from "next-intl";

import { renderCellValue } from "@/components/standard-views/standard-view-list";
import { isAiScoreFieldType } from "@/lib/workspace/ai-field";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";
import type { AppLocale } from "@/i18n/config";

type Option = { label: string; apiName: string };

function stageValue(record: PilotRecordListItem, fieldApiName: string): string {
  const raw = record.customData[fieldApiName];
  if (raw == null) return "";
  if (typeof raw === "object" && raw !== null && "apiName" in raw) {
    return String((raw as { apiName?: unknown }).apiName ?? "");
  }
  return String(raw);
}

export function StandardViewKanban({
  records,
  columns,
  fieldByApi,
  schemas,
  resolveLookupHref,
  kanbanFieldApiName,
  picklistOptions,
  canUpdate,
  canEditKanbanField = true,
  onSelect,
  onStageChange,
}: {
  records: PilotRecordListItem[];
  columns: string[];
  fieldByApi: Map<string, SchemaFieldDefinition>;
  schemas?: CustomObjectSchemaListItem[];
  resolveLookupHref?: (targetSchemaId: string, recordId: string) => string | null;
  kanbanFieldApiName: string;
  picklistOptions: Option[];
  canUpdate: boolean;
  /** Field-level edit for the kanban stage field. */
  canEditKanbanField?: boolean;
  onSelect: (id: string) => void;
  onStageChange: (recordId: string, fieldApiName: string, value: string) => void;
}) {
  const locale = useLocale() as AppLocale;
  const previewCols = columns.filter((c) => c !== kanbanFieldApiName).slice(0, 3);
  const canMoveCards = canUpdate && canEditKanbanField;

  const byStage = useMemo(() => {
    const map = new Map<string, PilotRecordListItem[]>();
    for (const opt of picklistOptions) {
      map.set(opt.apiName, []);
    }
    map.set("__none__", []);
    for (const record of records) {
      const stage = stageValue(record, kanbanFieldApiName);
      const key = stage && map.has(stage) ? stage : "__none__";
      map.get(key)!.push(record);
    }
    return map;
  }, [records, picklistOptions, kanbanFieldApiName]);

  const boards: Array<{ key: string; label: string }> = [
    ...picklistOptions.map((o) => ({ key: o.apiName, label: o.label })),
    { key: "__none__", label: "—" },
  ];

  return (
    <div className="flex max-w-full gap-[length:var(--space-3)] overflow-x-auto overscroll-x-contain pb-[length:var(--space-2)]">
      {boards.map((board) => {
        const items = byStage.get(board.key) ?? [];
        if (board.key === "__none__" && items.length === 0) return null;
        return (
          <section
            key={board.key}
            className="flex w-[16rem] shrink-0 flex-col rounded-[var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-2)]"
            onDragOver={(e) => {
              if (canMoveCards && board.key !== "__none__") e.preventDefault();
            }}
            onDrop={(e) => {
              if (!canMoveCards || board.key === "__none__") return;
              e.preventDefault();
              const recordId = e.dataTransfer.getData("text/record-id");
              if (recordId) {
                void onStageChange(recordId, kanbanFieldApiName, board.key);
              }
            }}
          >
            <header className="flex items-center justify-between border-b border-[var(--border-1)] px-[length:var(--space-3)] py-[length:var(--space-2)]">
              <h3 className="text-[length:var(--text-sm)] font-semibold text-[var(--fg-1)]">
                {board.label}
              </h3>
              <span className="text-[length:var(--text-xs)] text-[var(--fg-4)]">{items.length}</span>
            </header>
            <ul className="flex max-h-[60vh] flex-col gap-[length:var(--space-2)] overflow-y-auto p-[length:var(--space-2)]">
              {items.map((record) => (
                <li
                  key={record.id}
                  draggable={canMoveCards}
                  onDragStart={(e) => {
                    e.dataTransfer.setData("text/record-id", record.id);
                  }}
                  className="cursor-pointer rounded-[var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-2)] shadow-sm"
                  onClick={() => onSelect(record.id)}
                >
                  <p className="truncate font-medium text-[var(--fg-1)]" title={record.name}>
                    {record.name}
                  </p>
                  {previewCols.map((col) => {
                    const field = fieldByApi.get(col);
                    const isScore = field ? isAiScoreFieldType(field.type) : false;
                    return (
                      <div
                        key={col}
                        className="mt-1 text-[length:var(--text-xs)] text-[var(--fg-3)]"
                      >
                        {isScore ? (
                          <div className="flex flex-col gap-0.5">
                            <span>{field?.name}</span>
                            {renderCellValue(record, col, field, {
                              schemas,
                              resolveLookupHref,
                              locale,
                            })}
                          </div>
                        ) : (
                          <p className="truncate">
                            {field?.name}:{" "}
                            {renderCellValue(record, col, field, {
                              schemas,
                              resolveLookupHref,
                              locale,
                            })}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
