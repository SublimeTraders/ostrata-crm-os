"use client";

import { ChevronDown, ChevronUp, GripVertical, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiNameField } from "@/components/workspace/api-name-field";
import { selectOptionFromLabel, type SelectFieldOption } from "@/lib/workspace/select-field";
import { cn } from "@/lib/utils";

/** Prevent Radix Select typeahead from stealing keystrokes in sibling field-type dropdowns. */
export function suppressSelectTypeahead(
  event: React.KeyboardEvent<HTMLElement>,
): void {
  event.stopPropagation();
}

type Props = {
  options: SelectFieldOption[];
  onChange: (options: SelectFieldOption[]) => void;
  disabled?: boolean;
  className?: string;
  /** When true, admins can reorder values (display order in record lists and dropdowns). */
  allowReorder?: boolean;
};

export function SelectFieldOptionsEditor({
  options,
  onChange,
  disabled = false,
  className,
  allowReorder = false,
}: Props) {
  const t = useTranslations("configure.picklistEditor");
  const [dragIndex, setDragIndex] = React.useState<number | null>(null);
  const rowKeyCounterRef = React.useRef(0);
  const [rowKeys, setRowKeys] = React.useState<string[]>([]);

  React.useLayoutEffect(() => {
    setRowKeys((prev) => {
      if (prev.length >= options.length) return prev;
      const next = [...prev];
      while (next.length < options.length) {
        next.push(`pick-row-${rowKeyCounterRef.current++}`);
      }
      return next;
    });
  }, [options.length]);

  function updateOption(index: number, patch: Partial<SelectFieldOption>) {
    onChange(
      options.map((option, i) => (i === index ? { ...option, ...patch } : option)),
    );
  }

  function addOption() {
    setRowKeys((prev) => [...prev, `pick-row-${rowKeyCounterRef.current++}`]);
    onChange([
      ...options,
      { label: "", apiName: `option_${options.length + 1}` },
    ]);
  }

  function removeOption(index: number) {
    setRowKeys((prev) => prev.filter((_, i) => i !== index));
    onChange(options.filter((_, i) => i !== index));
  }

  function moveOption(from: number, to: number) {
    if (from === to || from < 0 || to < 0 || from >= options.length || to >= options.length) {
      return;
    }

    setRowKeys((prev) => {
      const next = [...prev];
      const [movedKey] = next.splice(from, 1);
      next.splice(to, 0, movedKey!);
      return next;
    });

    const nextOptions = [...options];
    const [moved] = nextOptions.splice(from, 1);
    nextOptions.splice(to, 0, moved!);
    onChange(nextOptions);
  }

  return (
    <div className={cn("flex flex-col gap-[length:var(--space-4)]", className)}>
      <div className="flex flex-wrap items-start justify-between gap-[length:var(--space-4)]">
        <div>
          <p className="text-[length:var(--text-sm)] font-medium text-[var(--fg-2)]">
            {t("heading")}
          </p>
          {!allowReorder ? (
            <p className="mt-[length:var(--space-1)] max-w-prose text-[length:var(--text-xs)] text-[var(--fg-4)]">
              {t("optionalHint")}
            </p>
          ) : null}
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={addOption}
          disabled={disabled}
        >
          <Plus className="size-3.5" aria-hidden />
          {t("addValue")}
        </Button>
      </div>

      {options.length === 0 ? (
        <p className="text-[length:var(--text-sm)] text-[var(--fg-4)]">{t("emptyHint")}</p>
      ) : (
        <ul className="flex flex-col gap-[length:var(--space-4)]">
          {options.map((option, index) => {
            const rowKey = rowKeys[index] ?? `pick-row-${index}`;
            const labelId = `pick-label-${rowKey}`;
            const apiId = `pick-api-${rowKey}`;

            return (
              <li
                key={rowKey}
                draggable={allowReorder && !disabled}
                onDragStart={() => setDragIndex(index)}
                onDragOver={(event) => {
                  if (!allowReorder || disabled) return;
                  event.preventDefault();
                }}
                onDrop={(event) => {
                  if (!allowReorder || disabled || dragIndex == null) return;
                  event.preventDefault();
                  moveOption(dragIndex, index);
                  setDragIndex(null);
                }}
                onDragEnd={() => setDragIndex(null)}
                className={cn(
                  "rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] p-[length:var(--space-4)]",
                  dragIndex === index && "opacity-60",
                )}
              >
                <div className="flex flex-col gap-[length:var(--space-4)] sm:flex-row sm:items-start">
                  {allowReorder ? (
                    <button
                      type="button"
                      className="mt-1 shrink-0 cursor-grab text-[var(--fg-4)] active:cursor-grabbing"
                      aria-label={t("dragToReorder")}
                      disabled={disabled}
                    >
                      <GripVertical className="size-4" aria-hidden />
                    </button>
                  ) : null}
                  <div className="grid min-w-0 flex-1 gap-[length:var(--space-4)] sm:grid-cols-2">
                    <div className="flex flex-col gap-[length:var(--space-2)]">
                      <Label htmlFor={labelId}>{t("label")}</Label>
                      <Input
                        id={labelId}
                        value={option.label}
                        onChange={(event) => {
                          const label = event.target.value;
                          updateOption(index, {
                            label,
                            apiName:
                              option.apiName || selectOptionFromLabel(label).apiName,
                          });
                        }}
                        onKeyDown={suppressSelectTypeahead}
                        disabled={disabled}
                        placeholder={t("labelPlaceholder")}
                      />
                    </div>
                    <ApiNameField
                      id={apiId}
                      value={option.apiName}
                      onChange={(apiName) => updateOption(index, { apiName })}
                      suggestFrom={option.label}
                      disabled={disabled}
                      onKeyDown={suppressSelectTypeahead}
                    />
                  </div>
                  <div className="flex shrink-0 gap-1 self-start sm:mt-6">
                    {allowReorder ? (
                      <>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => moveOption(index, index - 1)}
                          disabled={disabled || index === 0}
                          aria-label={t("moveUp")}
                        >
                          <ChevronUp className="size-4" aria-hidden />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => moveOption(index, index + 1)}
                          disabled={disabled || index === options.length - 1}
                          aria-label={t("moveDown")}
                        >
                          <ChevronDown className="size-4" aria-hidden />
                        </Button>
                      </>
                    ) : null}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => removeOption(index)}
                      disabled={disabled}
                      aria-label={t("removeValue")}
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
