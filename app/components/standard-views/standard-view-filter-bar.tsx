"use client";

import { Plus, X } from "lucide-react";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { StandardViewStoredFilter } from "@/lib/standard-views/types";
import { isPicklistFieldType } from "@/lib/workspace/select-field";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";
import { cn } from "@/lib/utils";

type PanelPosition = { top: number; left: number; width: number };

function measureFilterPanel(button: HTMLElement): PanelPosition {
  const rect = button.getBoundingClientRect();
  const width = Math.min(22 * 16, window.innerWidth - 16);
  const left = Math.min(
    Math.max(8, rect.left),
    window.innerWidth - width - 8,
  );
  return { top: rect.bottom + 4, left, width };
}

function isSelectPortalNode(node: EventTarget): boolean {
  return (
    node instanceof Element &&
    (node.matches("[data-slot='select-content']") ||
      node.hasAttribute("data-radix-popper-content-wrapper"))
  );
}

function isNumericFieldType(type: string): boolean {
  return type === "number" || type === "currency" || type === "percent";
}

function isDateFieldType(type: string): boolean {
  return type === "date" || type === "datetime";
}

function describeFilterParts(
  filter: StandardViewStoredFilter,
  fieldName: string,
  labels: {
    empty: string;
    hasValue: string;
    between: string;
    on: string;
    before: string;
    after: string;
    onOrBefore: string;
    onOrAfter: string;
  },
): { label: string; detail: string } {
  if (filter.empty === "empty") return { label: fieldName, detail: labels.empty };
  if (filter.empty === "not_empty") return { label: fieldName, detail: labels.hasValue };
  if (filter.numericOp && filter.numericValue != null) {
    const op =
      filter.numericOp === "eq"
        ? "="
        : filter.numericOp === "gt"
          ? ">"
          : filter.numericOp === "gte"
            ? "≥"
            : filter.numericOp === "lt"
              ? "<"
              : "≤";
    return { label: fieldName, detail: `${op} ${filter.numericValue}` };
  }
  if (filter.dateOp === "between" && filter.matchValues && filter.matchValues.length >= 2) {
    const sorted = [...filter.matchValues].sort();
    return {
      label: fieldName,
      detail: `${labels.between} ${sorted[0]} → ${sorted[sorted.length - 1]}`,
    };
  }
  if (filter.dateOp && filter.dateValue) {
    const op =
      filter.dateOp === "eq"
        ? labels.on
        : filter.dateOp === "lt"
          ? labels.before
          : filter.dateOp === "gt"
            ? labels.after
            : filter.dateOp === "lte"
              ? labels.onOrBefore
              : filter.dateOp === "gte"
                ? labels.onOrAfter
                : filter.dateOp;
    return { label: fieldName, detail: `${op} ${filter.dateValue}` };
  }
  if (filter.matchValues?.length) {
    return { label: fieldName, detail: filter.matchValues.join(", ") };
  }
  if (filter.userPhrase) {
    const colon = filter.userPhrase.indexOf(":");
    if (colon > 0) {
      return {
        label: filter.userPhrase.slice(0, colon).trim() || fieldName,
        detail: filter.userPhrase.slice(colon + 1).trim(),
      };
    }
    return { label: fieldName, detail: filter.userPhrase };
  }
  return { label: fieldName, detail: "" };
}

type DraftMode = "match" | "contains" | "empty" | "not_empty" | "numeric" | "date";
type DateOp = "eq" | "lt" | "gt" | "lte" | "gte" | "between";

export function StandardViewFilterBar({
  fields,
  filters,
  filtersArePersonal,
  pending,
  onChange,
  onResetDefaults,
}: {
  fields: SchemaFieldDefinition[];
  filters: StandardViewStoredFilter[];
  filtersArePersonal: boolean;
  pending?: boolean;
  onChange: (next: StandardViewStoredFilter[]) => void;
  onResetDefaults: () => void;
}) {
  const t = useTranslations("views.standard");
  const [open, setOpen] = useState(false);
  const [fieldApi, setFieldApi] = useState(fields[0]?.apiName ?? "");
  const [mode, setMode] = useState<DraftMode>("match");
  const [value, setValue] = useState("");
  const [valueTo, setValueTo] = useState("");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [panelPos, setPanelPos] = useState<PanelPosition | null>(null);

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) {
      setPanelPos(null);
      return;
    }
    function updatePosition() {
      const trigger = triggerRef.current;
      if (!trigger) return;
      setPanelPos(measureFilterPanel(trigger));
    }
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(event: MouseEvent) {
      const path = event.composedPath();
      if (
        (triggerRef.current && path.includes(triggerRef.current)) ||
        (panelRef.current && path.includes(panelRef.current))
      ) {
        return;
      }
      // Radix Select portals the list to document.body, so treat it as inside the panel.
      if (path.some(isSelectPortalNode)) {
        return;
      }
      setOpen(false);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector("[data-slot='select-content']")) return;
      setOpen(false);
    }
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);
  const [numericOp, setNumericOp] = useState<"eq" | "gt" | "gte" | "lt" | "lte">("eq");
  const [dateOp, setDateOp] = useState<DateOp>("eq");

  const fieldByApi = useMemo(
    () => new Map(fields.map((f) => [f.apiName, f])),
    [fields],
  );

  const selectedField = fieldByApi.get(fieldApi);

  const chipLabels = useMemo(
    () => ({
      empty: t("filterEmpty"),
      hasValue: t("filterNotEmpty"),
      between: t("filterDateBetween"),
      on: t("filterDateOn"),
      before: t("filterDateBefore"),
      after: t("filterDateAfter"),
      onOrBefore: t("filterDateOnOrBefore"),
      onOrAfter: t("filterDateOnOrAfter"),
    }),
    [t],
  );

  function operatorsForField(field: SchemaFieldDefinition | undefined): DraftMode[] {
    if (!field) return ["match"];
    if (isNumericFieldType(field.type)) {
      return ["numeric", "empty", "not_empty"];
    }
    if (isDateFieldType(field.type)) {
      return ["date", "empty", "not_empty"];
    }
    if (isPicklistFieldType(field.type) || field.type === "checkbox") {
      return ["match", "empty", "not_empty"];
    }
    return ["contains", "match", "empty", "not_empty"];
  }

  function onFieldChange(apiName: string) {
    setFieldApi(apiName);
    const field = fieldByApi.get(apiName);
    const ops = operatorsForField(field);
    setMode(ops[0] ?? "match");
    setValue("");
    setValueTo("");
    setDateOp("eq");
  }

  function addFilter() {
    const field = fieldByApi.get(fieldApi);
    if (!field) return;

    let next: StandardViewStoredFilter | null = null;
    if (mode === "empty" || mode === "not_empty") {
      next = {
        fieldApiName: field.apiName,
        empty: mode,
        userPhrase: `${field.name} ${mode === "empty" ? "empty" : "has value"}`,
      };
    } else if (mode === "numeric") {
      const n = Number.parseFloat(value);
      if (!Number.isFinite(n)) return;
      next = {
        fieldApiName: field.apiName,
        numericOp,
        numericValue: n,
        userPhrase: `${field.name} ${numericOp} ${n}`,
      };
    } else if (mode === "date") {
      if (dateOp === "between") {
        const from = value.trim();
        const to = valueTo.trim();
        if (!from || !to) return;
        const sorted = [from, to].sort();
        next = {
          fieldApiName: field.apiName,
          dateOp: "between",
          matchValues: sorted,
          userPhrase: `${field.name} between ${sorted[0]} and ${sorted[1]}`,
        };
      } else {
        if (!value.trim()) return;
        next = {
          fieldApiName: field.apiName,
          dateOp,
          dateValue: value.trim(),
          userPhrase: `${field.name} ${dateOp} ${value.trim()}`,
        };
      }
    } else {
      if (!value.trim()) return;
      next = {
        fieldApiName: field.apiName,
        matchValues: [value.trim()],
        userPhrase: `${field.name}: ${value.trim()}`,
      };
    }

    onChange([...filters, next]);
    setValue("");
    setValueTo("");
    setOpen(false);
  }

  const availableOps = operatorsForField(selectedField);

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-[length:var(--space-2)]">
      {filters.map((filter, index) => {
        const name = fieldByApi.get(filter.fieldApiName)?.name ?? filter.fieldApiName;
        const { label, detail } = describeFilterParts(filter, name, chipLabels);
        return (
          <span
            key={`${filter.fieldApiName}-${index}`}
            className="inline-flex max-w-full items-center gap-1.5 rounded-[length:var(--radius-sm)] border border-[var(--accent)] bg-[var(--accent-soft)] px-2.5 py-1.5 text-[length:var(--text-sm)] text-[var(--fg-1)]"
          >
            <span className="min-w-0 truncate">
              <span className="font-medium">{label}</span>
              {detail ? (
                <>
                  <span className="text-[var(--fg-3)]"> · </span>
                  <span className="text-[var(--fg-2)]">{detail}</span>
                </>
              ) : null}
            </span>
            <button
              type="button"
              className="flex size-4 shrink-0 items-center justify-center rounded-[length:var(--radius-xs)] text-[var(--fg-3)] transition-colors hover:bg-[color-mix(in_oklch,var(--accent)_18%,transparent)] hover:text-[var(--accent)]"
              aria-label={t("removeFilter")}
              disabled={pending}
              onClick={() => onChange(filters.filter((_, i) => i !== index))}
            >
              <X className="size-3" strokeWidth={2.5} aria-hidden />
            </button>
          </span>
        );
      })}

      <div className="max-w-full">
        <Button
          ref={triggerRef}
          type="button"
          size="sm"
          variant={open ? "secondary" : "outline"}
          className="max-w-full"
          aria-expanded={open}
          disabled={pending || fields.length === 0}
          onClick={() => setOpen((v) => !v)}
        >
          <Plus className="size-3.5 shrink-0" aria-hidden />
          <span className="truncate">{t("addFilter")}</span>
        </Button>
        {open && panelPos
          ? createPortal(
              <div
                ref={panelRef}
                className={cn(
                  "fixed z-[200] rounded-[var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-3 shadow-[var(--shadow-3)]",
                )}
                style={{
                  top: panelPos.top,
                  left: panelPos.left,
                  width: panelPos.width,
                }}
              >
                <div className="space-y-2">
                  <div>
                    <Label className="text-[length:var(--text-xs)]">{t("filterField")}</Label>
                    <Select value={fieldApi} onValueChange={onFieldChange}>
                      <SelectTrigger className="mt-1 h-8">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {fields.map((f) => (
                          <SelectItem key={f.apiName} value={f.apiName}>
                            {f.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-[length:var(--text-xs)]">{t("filterOperator")}</Label>
                    <Select
                      value={mode}
                      onValueChange={(v) => setMode(v as DraftMode)}
                    >
                      <SelectTrigger className="mt-1 h-8">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {availableOps.includes("contains") ? (
                          <SelectItem value="contains">{t("filterContains")}</SelectItem>
                        ) : null}
                        {availableOps.includes("match") ? (
                          <SelectItem value="match">{t("filterEquals")}</SelectItem>
                        ) : null}
                        {availableOps.includes("numeric") ? (
                          <SelectItem value="numeric">{t("filterNumeric")}</SelectItem>
                        ) : null}
                        {availableOps.includes("date") ? (
                          <SelectItem value="date">{t("filterDate")}</SelectItem>
                        ) : null}
                        {availableOps.includes("empty") ? (
                          <SelectItem value="empty">{t("filterEmpty")}</SelectItem>
                        ) : null}
                        {availableOps.includes("not_empty") ? (
                          <SelectItem value="not_empty">{t("filterNotEmpty")}</SelectItem>
                        ) : null}
                      </SelectContent>
                    </Select>
                  </div>

                  {mode === "numeric" ? (
                    <div className="grid grid-cols-2 gap-2">
                      <Select
                        value={numericOp}
                        onValueChange={(v) =>
                          setNumericOp(v as typeof numericOp)
                        }
                      >
                        <SelectTrigger className="h-8">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="eq">=</SelectItem>
                          <SelectItem value="gt">&gt;</SelectItem>
                          <SelectItem value="gte">≥</SelectItem>
                          <SelectItem value="lt">&lt;</SelectItem>
                          <SelectItem value="lte">≤</SelectItem>
                        </SelectContent>
                      </Select>
                      <Input
                        className="h-8"
                        type="number"
                        value={value}
                        onChange={(e) => setValue(e.target.value)}
                      />
                    </div>
                  ) : null}

                  {mode === "date" ? (
                    <div className="space-y-2">
                      <Select
                        value={dateOp}
                        onValueChange={(v) => setDateOp(v as DateOp)}
                      >
                        <SelectTrigger className="h-8">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="eq">{t("filterDateOn")}</SelectItem>
                          <SelectItem value="between">{t("filterDateBetween")}</SelectItem>
                          <SelectItem value="lt">{t("filterDateBefore")}</SelectItem>
                          <SelectItem value="gt">{t("filterDateAfter")}</SelectItem>
                          <SelectItem value="lte">{t("filterDateOnOrBefore")}</SelectItem>
                          <SelectItem value="gte">{t("filterDateOnOrAfter")}</SelectItem>
                        </SelectContent>
                      </Select>
                      {dateOp === "between" ? (
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <Label className="text-[length:var(--text-2xs)] text-[var(--fg-3)]">
                              {t("filterDateFrom")}
                            </Label>
                            <Input
                              className="mt-1 h-8"
                              type="date"
                              value={value}
                              onChange={(e) => setValue(e.target.value)}
                            />
                          </div>
                          <div>
                            <Label className="text-[length:var(--text-2xs)] text-[var(--fg-3)]">
                              {t("filterDateTo")}
                            </Label>
                            <Input
                              className="mt-1 h-8"
                              type="date"
                              value={valueTo}
                              onChange={(e) => setValueTo(e.target.value)}
                            />
                          </div>
                        </div>
                      ) : (
                        <Input
                          className="h-8"
                          type="date"
                          value={value}
                          onChange={(e) => setValue(e.target.value)}
                        />
                      )}
                    </div>
                  ) : null}

                  {(mode === "match" || mode === "contains") &&
                  selectedField &&
                  isPicklistFieldType(selectedField.type) &&
                  selectedField.selectOptions?.length ? (
                    <Select value={value || undefined} onValueChange={setValue}>
                      <SelectTrigger className="h-8">
                        <SelectValue placeholder={t("filterValue")} />
                      </SelectTrigger>
                      <SelectContent>
                        {selectedField.selectOptions.map((opt) => (
                          <SelectItem key={opt.apiName} value={opt.apiName}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : null}

                  {(mode === "match" || mode === "contains") &&
                  !(
                    selectedField &&
                    isPicklistFieldType(selectedField.type) &&
                    selectedField.selectOptions?.length
                  ) ? (
                    <Input
                      className="h-8"
                      value={value}
                      placeholder={t("filterValue")}
                      onChange={(e) => setValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") addFilter();
                      }}
                    />
                  ) : null}

                  <div className="flex justify-end gap-2 pt-1">
                    <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
                      {t("cancel")}
                    </Button>
                    <Button type="button" size="sm" onClick={addFilter}>
                      {t("addFilter")}
                    </Button>
                  </div>
                </div>
              </div>,
              document.body,
            )
          : null}
      </div>

      {filtersArePersonal ? (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={pending}
          onClick={onResetDefaults}
        >
          {t("resetFilters")}
        </Button>
      ) : null}
    </div>
  );
}
