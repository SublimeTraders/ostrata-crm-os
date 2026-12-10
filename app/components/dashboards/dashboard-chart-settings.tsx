"use client";

import type { ReactNode } from "react";
import {
  BarChart3,
  Gauge,
  LineChart,
  PieChart,
  X,
} from "lucide-react";
import { useTranslations } from "next-intl";

import {
  aggregateOpNeedsField,
  aggregateOpsForFieldType,
  coerceAggregateOp,
  DEFAULT_DATE_GRANULARITY,
  isDateLikeFieldType,
} from "@/lib/dashboards/chart-aggregate";
import type {
  AggregateOp,
  AxisNameDisplay,
  AxisSort,
  ChartConfiguration,
  ChartType,
  DateGranularity,
} from "@/lib/dashboards/types";
import { DashboardCompactSelect } from "@/components/dashboards/dashboard-compact-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

export type ChartSourceSchema = {
  id: string;
  name: string;
  apiName: string;
  fields: Array<{
    apiName: string;
    name: string;
    type: string;
    selectOptions?: Array<{ apiName: string; label: string }>;
  }>;
};

type DashboardChartSettingsProps = {
  title: string;
  config: ChartConfiguration;
  schemas: ChartSourceSchema[];
  onTitleChange: (title: string) => void;
  onChange: (partial: Partial<ChartConfiguration>) => void;
  onOpenFilter: () => void;
  onSaveWidget?: () => void;
};

const CHART_TYPES: Array<{ type: ChartType; icon: typeof BarChart3 }> = [
  { type: "bar", icon: BarChart3 },
  { type: "line", icon: LineChart },
  { type: "pie", icon: PieChart },
  { type: "gauge", icon: Gauge },
];

const GRANULARITIES: DateGranularity[] = [
  "day",
  "week",
  "month",
  "quarter",
  "year",
  "day_of_week",
  "month_of_year",
  "quarter_of_year",
];

const SORT_OPTIONS: AxisSort[] = [
  "alphabetical",
  "value_asc",
  "value_desc",
  "position",
  "manual",
];

const AXIS_NAME_OPTIONS: AxisNameDisplay[] = ["none", "x", "y", "both"];

const OPS_NEEDING_RATIO = new Set<AggregateOp>([
  "count",
  "count_empty",
  "count_not_empty",
  "percent_empty",
  "percent_not_empty",
  "count_true",
  "count_false",
]);

function SettingsRow({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="dashboard-builder__settings-row">
      <span className="dashboard-builder__settings-label">{label}</span>
      <div>{children}</div>
    </div>
  );
}

function fieldTypeOf(
  fields: ChartSourceSchema["fields"],
  apiName: string | null | undefined,
): string | null {
  if (!apiName) return null;
  return fields.find((f) => f.apiName === apiName)?.type ?? null;
}

export function DashboardChartSettings({
  title,
  config,
  schemas,
  onTitleChange,
  onChange,
  onOpenFilter,
  onSaveWidget,
}: DashboardChartSettingsProps) {
  const t = useTranslations("Dashboards");
  const source = schemas.find((s) => s.id === config.sourceSchemaId);
  const fields = source?.fields ?? [];
  const filterCount = config.filterGroup?.rules.length ?? 0;
  const hasFilter = filterCount > 0;

  const primaryType = fieldTypeOf(fields, config.primaryAxisField);
  const primaryIsDate = primaryType ? isDateLikeFieldType(primaryType) : false;
  const secondaryType = fieldTypeOf(fields, config.secondaryGroupByField);
  const secondaryIsDate = secondaryType
    ? isDateLikeFieldType(secondaryType)
    : false;

  const aggregateType = fieldTypeOf(fields, config.aggregateField);
  const measureOps = aggregateOpsForFieldType(aggregateType, config.chartType);
  const showAxes = config.chartType !== "aggregate" && config.chartType !== "gauge";
  const showPieExtras = config.chartType === "pie";
  const showRatio =
    Boolean(config.aggregateField) &&
    OPS_NEEDING_RATIO.has(config.aggregateOp) &&
    (aggregateType === "select" ||
      aggregateType === "multi_select" ||
      aggregateType === "checkbox" ||
      aggregateType === "boolean" ||
      aggregateType === "picklist");

  function opLabel(op: AggregateOp): string {
    return t(`agg_${op}` as "agg_count");
  }

  function granularityLabel(g: DateGranularity): string {
    return t(`granularity_${g}` as "granularity_month");
  }

  function sortLabel(s: AxisSort): string {
    return t(`sort_${s}` as "sort_alphabetical");
  }

  const sourceOptions = [
    { value: "__none__", label: t("selectSource") },
    ...schemas.map((schema) => ({ value: schema.id, label: schema.name })),
  ];
  const fieldOptions = fields.map((field) => ({
    value: field.apiName,
    label: field.name,
  }));
  const primaryFieldOptions = [
    { value: "__none__", label: t("selectField") },
    ...fieldOptions,
  ];
  const groupByFieldOptions = [
    { value: "__none__", label: t("none") },
    ...fieldOptions,
  ];
  const measureFieldOptions = [
    { value: "__count_all__", label: t("countAll") },
    ...fieldOptions,
  ];
  const measureOpOptions = measureOps.map((op) => ({
    value: op,
    label: opLabel(op),
  }));
  const granularityOptions = GRANULARITIES.map((g) => ({
    value: g,
    label: granularityLabel(g),
  }));
  const sortOptions = SORT_OPTIONS.map((opt) => ({
    value: opt,
    label: sortLabel(opt),
  }));
  const secondarySortOptions = SORT_OPTIONS.filter(
    (o) => o !== "value_asc" && o !== "value_desc",
  ).map((opt) => ({
    value: opt,
    label: sortLabel(opt),
  }));
  const axisNameOptions = AXIS_NAME_OPTIONS.map((opt) => ({
    value: opt,
    label: t(`axisName_${opt}` as "axisName_none"),
  }));
  const numberFormatOptions = [
    { value: "short", label: t("formatShort") },
    { value: "full", label: t("formatFull") },
  ];

  function setPrimaryField(value: string) {
    const apiName = value === "__none__" ? null : value;
    const type = fieldTypeOf(fields, apiName);
    const isDate = type ? isDateLikeFieldType(type) : false;
    onChange({
      primaryAxisField: apiName,
      dateGranularity: isDate
        ? (config.dateGranularity ?? DEFAULT_DATE_GRANULARITY)
        : null,
    });
  }

  function setMeasureField(value: string) {
    if (value === "__count_all__") {
      onChange({
        aggregateField: null,
        aggregateOp: "count",
        ratioOptionValue: null,
      });
      return;
    }
    const type = fieldTypeOf(fields, value);
    const nextOp = coerceAggregateOp(config.aggregateOp, type, config.chartType);
    onChange({
      aggregateField: value,
      aggregateOp: nextOp,
      ratioOptionValue: null,
    });
  }

  function setMeasureOp(value: string) {
    const op = value as AggregateOp;
    if (!aggregateOpNeedsField(op)) {
      onChange({ aggregateOp: op, aggregateField: null });
      return;
    }
    onChange({
      aggregateOp: op,
      aggregateField: config.aggregateField,
    });
  }

  function setSecondaryField(value: string) {
    const apiName = value === "__none__" ? null : value;
    const type = fieldTypeOf(fields, apiName);
    const isDate = type ? isDateLikeFieldType(type) : false;
    onChange({
      secondaryGroupByField: apiName,
      secondaryDateGranularity: isDate
        ? (config.secondaryDateGranularity ?? DEFAULT_DATE_GRANULARITY)
        : null,
      ...(apiName ? {} : { secondarySortBy: null }),
    });
  }

  return (
    <div className="dashboard-builder__sidebar-inner">
      <h3 className="dashboard-builder__section-title" style={{ marginTop: 0 }}>
        {t("chartSettings")}
      </h3>

      <SettingsRow label={t("title")}>
        <Input
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          className="w-full min-w-0"
        />
      </SettingsRow>

      <div className="dashboard-builder__chart-type-row" role="group" aria-label={t("chartType")}>
        {CHART_TYPES.map(({ type, icon: Icon }) => (
          <button
            key={type}
            type="button"
            title={type}
            className={cn(
              "dashboard-builder__chart-type-btn",
              (config.chartType === "aggregate" ? "gauge" : config.chartType) ===
                type && "dashboard-builder__chart-type-btn--active",
            )}
            onClick={() => onChange({ chartType: type })}
          >
            <Icon className="size-4" />
          </button>
        ))}
      </div>

      <h4 className="dashboard-builder__section-title">{t("sectionData")}</h4>
      <SettingsRow label={t("source")}>
        <DashboardCompactSelect
          value={config.sourceSchemaId || "__none__"}
          placeholder={t("selectSource")}
          searchable
          searchPlaceholder={t("searchSources")}
          options={sourceOptions}
          onValueChange={(value) =>
            onChange({
              sourceSchemaId: value === "__none__" ? "" : value,
              primaryAxisField: null,
              aggregateField: null,
              aggregateOp: "count",
              secondaryGroupByField: null,
              dateGranularity: null,
              secondaryDateGranularity: null,
              ratioOptionValue: null,
            })
          }
        />
      </SettingsRow>
      <SettingsRow label={t("filter")}>
        <div
          className={cn(
            "dashboard-builder__filter-control",
            hasFilter && "dashboard-builder__filter-control--active",
          )}
        >
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={cn(
              "dashboard-builder__filter-btn",
              hasFilter && "dashboard-builder__filter-btn--active",
            )}
            onClick={onOpenFilter}
          >
            {hasFilter
              ? t("filterCount", { count: filterCount })
              : t("editFilter")}
          </Button>
          {hasFilter ? (
            <button
              type="button"
              className="dashboard-builder__filter-clear"
              aria-label={t("clearFilter")}
              onClick={() => onChange({ filterGroup: null })}
            >
              <X className="size-3" strokeWidth={2.5} aria-hidden />
            </button>
          ) : null}
        </div>
      </SettingsRow>

      {showAxes ? (
        <>
          <h4 className="dashboard-builder__section-title">{t("sectionXAxis")}</h4>
          <SettingsRow label={t("dataOnDisplay")}>
            <DashboardCompactSelect
              value={config.primaryAxisField || "__none__"}
              placeholder={t("selectField")}
              searchable
              searchPlaceholder={t("searchFields")}
              options={primaryFieldOptions}
              onValueChange={setPrimaryField}
            />
          </SettingsRow>
          {primaryIsDate ? (
            <SettingsRow label={t("granularity")}>
              <DashboardCompactSelect
                value={config.dateGranularity || DEFAULT_DATE_GRANULARITY}
                options={granularityOptions}
                onValueChange={(value) =>
                  onChange({ dateGranularity: value as DateGranularity })
                }
              />
            </SettingsRow>
          ) : null}
          <SettingsRow label={t("sortBy")}>
            <DashboardCompactSelect
              value={config.sortBy || "alphabetical"}
              options={sortOptions}
              onValueChange={(value) => onChange({ sortBy: value as AxisSort })}
            />
          </SettingsRow>
          <SettingsRow label={t("omitZeros")}>
            <Switch
              checked={Boolean(config.omitZeroValues)}
              onCheckedChange={(checked) => onChange({ omitZeroValues: checked })}
            />
          </SettingsRow>
        </>
      ) : null}

      <h4 className="dashboard-builder__section-title">{t("sectionYAxis")}</h4>
      <SettingsRow label={t("dataOnDisplay")}>
        <div className="flex flex-col gap-[length:var(--space-2)]">
          <DashboardCompactSelect
            value={config.aggregateField || "__count_all__"}
            searchable
            searchPlaceholder={t("searchFields")}
            options={measureFieldOptions}
            onValueChange={setMeasureField}
          />
          {config.aggregateField ? (
            <DashboardCompactSelect
              value={coerceAggregateOp(
                config.aggregateOp,
                aggregateType,
                config.chartType,
              )}
              options={measureOpOptions}
              onValueChange={setMeasureOp}
            />
          ) : null}
        </div>
      </SettingsRow>

      {showAxes ? (
        <>
          <SettingsRow label={t("groupBy")}>
            <DashboardCompactSelect
              value={config.secondaryGroupByField || "__none__"}
              placeholder={t("selectField")}
              searchable
              searchPlaceholder={t("searchFields")}
              options={groupByFieldOptions}
              onValueChange={setSecondaryField}
            />
          </SettingsRow>
          {config.secondaryGroupByField && secondaryIsDate ? (
            <SettingsRow label={t("secondaryGranularity")}>
              <DashboardCompactSelect
                value={
                  config.secondaryDateGranularity || DEFAULT_DATE_GRANULARITY
                }
                options={granularityOptions}
                onValueChange={(value) =>
                  onChange({
                    secondaryDateGranularity: value as DateGranularity,
                  })
                }
              />
            </SettingsRow>
          ) : null}
          {config.secondaryGroupByField ? (
            <SettingsRow label={t("secondarySort")}>
              <DashboardCompactSelect
                value={config.secondarySortBy || "alphabetical"}
                options={secondarySortOptions}
                onValueChange={(value) =>
                  onChange({ secondarySortBy: value as AxisSort })
                }
              />
            </SettingsRow>
          ) : null}
        </>
      ) : null}

      {showRatio ? (
        <SettingsRow label={t("ratioOption")}>
          <Input
            className="h-7 w-full min-w-0 text-[length:var(--text-xs)]"
            value={config.ratioOptionValue ?? ""}
            placeholder={t("ratioOptionPlaceholder")}
            onChange={(e) =>
              onChange({
                ratioOptionValue: e.target.value.trim() ? e.target.value : null,
              })
            }
          />
        </SettingsRow>
      ) : null}

      <SettingsRow label={t("rangeMin")}>
        <Input
          type="number"
          className="h-7 w-full min-w-0 text-[length:var(--text-xs)]"
          value={config.rangeMin ?? ""}
          onChange={(e) => {
            const raw = e.target.value;
            onChange({
              rangeMin: raw === "" ? null : Number(raw),
            });
          }}
        />
      </SettingsRow>
      <SettingsRow label={t("rangeMax")}>
        <Input
          type="number"
          className="h-7 w-full min-w-0 text-[length:var(--text-xs)]"
          value={config.rangeMax ?? ""}
          onChange={(e) => {
            const raw = e.target.value;
            onChange({
              rangeMax: raw === "" ? null : Number(raw),
            });
          }}
        />
      </SettingsRow>
      {showAxes ? (
        <SettingsRow label={t("cumulative")}>
          <Switch
            checked={Boolean(config.cumulative)}
            onCheckedChange={(checked) => onChange({ cumulative: checked })}
          />
        </SettingsRow>
      ) : null}

      <h4 className="dashboard-builder__section-title">{t("sectionStyle")}</h4>
      {showAxes && config.chartType !== "pie" ? (
        <SettingsRow label={t("axisName")}>
          <DashboardCompactSelect
            value={config.axisNameDisplay || "none"}
            options={axisNameOptions}
            onValueChange={(value) =>
              onChange({ axisNameDisplay: value as AxisNameDisplay })
            }
          />
        </SettingsRow>
      ) : null}
      {config.secondaryGroupByField ? (
        <SettingsRow label={t("legend")}>
          <Switch
            checked={Boolean(config.displayLegend)}
            onCheckedChange={(checked) => onChange({ displayLegend: checked })}
          />
        </SettingsRow>
      ) : null}
      <SettingsRow label={t("numberFormat")}>
        <DashboardCompactSelect
          value={config.numberFormat}
          options={numberFormatOptions}
          onValueChange={(value) =>
            onChange({ numberFormat: value as "short" | "full" })
          }
        />
      </SettingsRow>
      {config.secondaryGroupByField ? (
        <SettingsRow label={t("stacked")}>
          <Switch
            checked={Boolean(config.stacked)}
            onCheckedChange={(checked) => onChange({ stacked: checked })}
          />
        </SettingsRow>
      ) : null}
      <SettingsRow label={t("hideEmpty")}>
        <Switch
          checked={Boolean(config.hideEmptyCategory)}
          onCheckedChange={(checked) =>
            onChange({ hideEmptyCategory: checked })
          }
        />
      </SettingsRow>
      {showPieExtras ? (
        <SettingsRow label={t("centerMetric")}>
          <Switch
            checked={Boolean(config.showCenterMetric)}
            onCheckedChange={(checked) =>
              onChange({ showCenterMetric: checked })
            }
          />
        </SettingsRow>
      ) : null}
      {config.chartType === "aggregate" || config.chartType === "gauge" ? (
        <>
          <SettingsRow label={t("prefix")}>
            <Input
              className="h-7 w-full min-w-0 text-[length:var(--text-xs)]"
              value={config.prefix ?? ""}
              onChange={(e) =>
                onChange({ prefix: e.target.value ? e.target.value : null })
              }
            />
          </SettingsRow>
          <SettingsRow label={t("suffix")}>
            <Input
              className="h-7 w-full min-w-0 text-[length:var(--text-xs)]"
              value={config.suffix ?? ""}
              onChange={(e) =>
                onChange({ suffix: e.target.value ? e.target.value : null })
              }
            />
          </SettingsRow>
        </>
      ) : null}

      {onSaveWidget ? (
        <div className="mt-[length:var(--space-4)] flex justify-end border-t border-[var(--border-1)] pt-[length:var(--space-3)]">
          <Button type="button" size="sm" onClick={onSaveWidget}>
            {t("saveWidget")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
