"use client";

import { ArrowLeft, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";

import { operandsForFieldType } from "@/lib/dashboards/filters";
import { isDateLikeFieldType } from "@/lib/dashboards/chart-aggregate";
import type {
  DashboardFilterGroup,
  DashboardFilterRule,
  FilterOperand,
  RelativeDateValue,
} from "@/lib/dashboards/types";
import type { ChartSourceSchema } from "@/components/dashboards/dashboard-chart-settings";
import { DashboardCompactSelect } from "@/components/dashboards/dashboard-compact-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const RELATIVE_DATES: RelativeDateValue[] = [
  "PAST_7_DAY",
  "PAST_30_DAY",
  "THIS_1_WEEK",
  "THIS_1_MONTH",
  "THIS_1_QUARTER",
  "THIS_1_YEAR",
  "NEXT_7_DAY",
  "NEXT_30_DAY",
];

const NO_VALUE_OPERANDS = new Set<FilterOperand>([
  "is_empty",
  "is_not_empty",
  "is_in_past",
  "is_in_future",
  "is_today",
]);

const NUMERIC_FIELD_TYPES = new Set([
  "number",
  "currency",
  "percent",
  "ai_score",
]);

/** Normalize stored filter value for `<input type="date">`. */
function toDateInputValue(value: string | undefined | null): string {
  if (!value) return "";
  const match = value.trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return match?.[1] ?? "";
}

const OPERAND_LABEL_KEYS: Partial<Record<FilterOperand, string>> = {
  contains: "operandContains",
  does_not_contain: "operandDoesNotContain",
  is: "operandIs",
  is_not: "operandIsNot",
  is_empty: "operandIsEmpty",
  is_not_empty: "operandIsNotEmpty",
  gte: "operandGte",
  lte: "operandLte",
  is_relative: "operandIsRelative",
  is_in_past: "operandIsInPast",
  is_in_future: "operandIsInFuture",
  is_today: "operandIsToday",
  is_before: "operandIsBefore",
  is_after: "operandIsAfter",
};

type DashboardFilterPanelProps = {
  group: DashboardFilterGroup | null | undefined;
  schema: ChartSourceSchema | null;
  onBack: () => void;
  onChange: (group: DashboardFilterGroup) => void;
};

function emptyGroup(): DashboardFilterGroup {
  return {
    id: crypto.randomUUID(),
    logic: "and",
    rules: [],
  };
}

function emptyRule(fieldApiName = ""): DashboardFilterRule {
  return {
    id: crypto.randomUUID(),
    fieldApiName,
    operand: "is_empty",
    value: "",
  };
}

export function DashboardFilterPanel({
  group,
  schema,
  onBack,
  onChange,
}: DashboardFilterPanelProps) {
  const t = useTranslations("Dashboards");
  const draft = group ?? emptyGroup();
  const fields = schema?.fields ?? [];

  function updateRule(ruleId: string, patch: Partial<DashboardFilterRule>) {
    onChange({
      ...draft,
      rules: draft.rules.map((rule) =>
        rule.id === ruleId ? { ...rule, ...patch } : rule,
      ),
    });
  }

  function removeRule(ruleId: string) {
    onChange({
      ...draft,
      rules: draft.rules.filter((rule) => rule.id !== ruleId),
    });
  }

  function addRule() {
    const firstField = fields[0]?.apiName ?? "";
    const fieldType = fields[0]?.type ?? "text_short";
    const operands = operandsForFieldType(fieldType);
    onChange({
      ...draft,
      rules: [
        ...draft.rules,
        {
          ...emptyRule(firstField),
          operand: operands[0] ?? "is_empty",
        },
      ],
    });
  }

  function operandLabel(op: FilterOperand): string {
    const key = OPERAND_LABEL_KEYS[op];
    return key ? t(key as "operandContains") : op;
  }

  return (
    <div className="dashboard-builder__sidebar-inner">
      <div className="mb-[length:var(--space-3)] flex items-center gap-[length:var(--space-2)]">
        <Button type="button" variant="ghost" size="sm" onClick={onBack}>
          <ArrowLeft className="size-4" />
          {t("back")}
        </Button>
      </div>

      <h3 className="dashboard-builder__section-title" style={{ marginTop: 0 }}>
        {t("conditions")}
      </h3>

      <div className="dashboard-builder__filter-where">
        <div className="dashboard-builder__filter-where-header">
          <span className="dashboard-builder__filter-where-title">{t("where")}</span>
          {draft.rules.length > 1 ? (
            <Select
              value={draft.logic}
              onValueChange={(value) =>
                onChange({
                  ...draft,
                  logic: value === "or" ? "or" : "and",
                })
              }
            >
              <SelectTrigger
                size="sm"
                className="dashboard-builder__filter-logic-trigger"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="and">{t("logicAnd")}</SelectItem>
                <SelectItem value="or">{t("logicOr")}</SelectItem>
              </SelectContent>
            </Select>
          ) : null}
        </div>

        <div className="dashboard-builder__filter-rules">
          {draft.rules.map((rule, index) => {
            const field = fields.find((f) => f.apiName === rule.fieldApiName);
            const fieldType = field?.type ?? "text_short";
            const operands = operandsForFieldType(fieldType);
            const needsValue = !NO_VALUE_OPERANDS.has(rule.operand);
            const isRelative = rule.operand === "is_relative";
            const selectOptions = field?.selectOptions ?? [];
            const isDateField = isDateLikeFieldType(fieldType);
            const isNumberField = NUMERIC_FIELD_TYPES.has(
              fieldType.trim().toLowerCase(),
            );
            const selectValue = (() => {
              const raw = (rule.value ?? "").trim().toLowerCase();
              if (!raw) return "__none__";
              return (
                selectOptions.find((opt) => opt.apiName.toLowerCase() === raw)
                  ?.apiName ?? "__none__"
              );
            })();

            return (
              <div key={rule.id}>
                {index > 0 ? (
                  <div className="dashboard-builder__filter-logic-divider">
                    {draft.logic === "and" ? t("logicAnd") : t("logicOr")}
                  </div>
                ) : null}

                <div className="dashboard-builder__filter-rule">
                  <div className="dashboard-builder__filter-rule-top">
                    <div className="min-w-0 flex-1">
                      <DashboardCompactSelect
                        value={rule.fieldApiName || "__none__"}
                        searchable
                        searchPlaceholder={t("searchFields")}
                        placeholder={t("selectField")}
                        options={[
                          { value: "__none__", label: t("selectField") },
                          ...fields.map((f) => ({
                            value: f.apiName,
                            label: f.name,
                          })),
                        ]}
                        onValueChange={(value) => {
                          const nextField = fields.find((f) => f.apiName === value);
                          const nextOperands = operandsForFieldType(
                            nextField?.type ?? "text_short",
                          );
                          updateRule(rule.id, {
                            fieldApiName: value === "__none__" ? "" : value,
                            operand: nextOperands[0] ?? "is_empty",
                            value: "",
                          });
                        }}
                      />
                    </div>
                    <button
                      type="button"
                      className="dashboard-builder__filter-rule-remove"
                      aria-label={t("removeRule")}
                      title={t("removeRule")}
                      onClick={() => removeRule(rule.id)}
                    >
                      <Trash2 className="size-3.5" aria-hidden />
                    </button>
                  </div>

                  <DashboardCompactSelect
                    value={rule.operand}
                    options={operands.map((op) => ({
                      value: op,
                      label: operandLabel(op),
                    }))}
                    onValueChange={(value) => {
                      const operand = value as FilterOperand;
                      updateRule(rule.id, {
                        operand,
                        value:
                          operand === "is_relative" ? RELATIVE_DATES[0] : "",
                      });
                    }}
                  />

                  {needsValue && isRelative ? (
                    <DashboardCompactSelect
                      value={
                        RELATIVE_DATES.includes(rule.value as RelativeDateValue)
                          ? (rule.value as RelativeDateValue)
                          : RELATIVE_DATES[0]
                      }
                      options={RELATIVE_DATES.map((d) => ({
                        value: d,
                        label: t(`relative_${d}` as "relative_PAST_7_DAY"),
                      }))}
                      onValueChange={(value) => updateRule(rule.id, { value })}
                    />
                  ) : null}

                  {needsValue && !isRelative && selectOptions.length > 0 ? (
                    <DashboardCompactSelect
                      value={selectValue}
                      searchable={selectOptions.length >= 6}
                      searchPlaceholder={t("searchOptions")}
                      placeholder={t("selectFilterValue")}
                      options={[
                        { value: "__none__", label: t("selectFilterValue") },
                        ...selectOptions.map((opt) => ({
                          value: opt.apiName,
                          label: opt.label,
                        })),
                      ]}
                      onValueChange={(value) =>
                        updateRule(rule.id, {
                          value: value === "__none__" ? "" : value,
                        })
                      }
                    />
                  ) : null}

                  {needsValue && !isRelative && selectOptions.length === 0 ? (
                    isDateField ? (
                      <Input
                        className="h-8 text-[length:var(--text-sm)]"
                        type="date"
                        value={toDateInputValue(rule.value)}
                        aria-label={t("filterDateValue")}
                        onChange={(e) =>
                          updateRule(rule.id, { value: e.target.value })
                        }
                      />
                    ) : (
                      <Input
                        className="h-8 text-[length:var(--text-sm)]"
                        type={isNumberField ? "number" : "text"}
                        value={rule.value ?? ""}
                        placeholder={t("filterValuePlaceholder")}
                        onChange={(e) =>
                          updateRule(rule.id, { value: e.target.value })
                        }
                      />
                    )
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-[length:var(--space-2)] w-full justify-start"
          onClick={addRule}
        >
          <Plus className="size-4" />
          {t("addFilterRule")}
        </Button>
      </div>
    </div>
  );
}
