"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { GripVertical, Trash2 } from "lucide-react";

import { DashboardEmptyWidgetArt } from "@/components/dashboards/dashboard-empty-widget-art";
import { fetchChartWidgetDataAction, loadViewWidgetDataAction } from "@/app/[locale]/dashboard/views/dashboard-actions";
import { formatCellValue } from "@/components/standard-views/standard-view-list";
import { formatChartCategoryLabel } from "@/lib/dashboards/chart-data";
import {
  DASHBOARD_GRID_BACKDROP_ROWS,
  DASHBOARD_GRID_COLUMNS,
} from "@/lib/dashboards/constants";
import {
  clampGridPosition,
  clientPointToGridCell,
  moveWidgetOnGrid,
  previewWidgetPosition,
  readCanvasGridMetrics,
  resizeWidgetOnGrid,
} from "@/lib/dashboards/grid-layout";
import type {
  ChartConfiguration,
  ChartWidgetData,
  GridPosition,
  IframeConfiguration,
  PageLayoutWidget,
  RichTextConfiguration,
  ViewConfiguration,
  WidgetConfiguration,
} from "@/lib/dashboards/types";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";
import { formatSchemaDate } from "@/lib/workspace/format-schema-date";
import { buildDashboardSystemFields } from "@/lib/dashboards/system-fields";
import {
  DashboardRichTextEditor,
  DashboardRichTextView,
  WidgetDraftActions,
} from "@/components/dashboards/dashboard-rich-text-editor";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const CHART_COLORS = [
  "var(--accent)",
  "color-mix(in srgb, var(--accent) 70%, #3b82f6)",
  "color-mix(in srgb, var(--accent) 55%, #10b981)",
  "color-mix(in srgb, var(--accent) 40%, #f59e0b)",
  "color-mix(in srgb, var(--accent) 30%, #ef4444)",
];

const VIEW_COL_MIN_PX = 128;

function formatChartAxisLabel(label: unknown): string {
  return formatChartCategoryLabel(label);
}

const CHART_X_TICK = {
  fontSize: 11,
  fill: "var(--fg-3)",
} as const;

/** Angled category ticks need room for labels like "Week of Jul 6, 2026". */
const CHART_X_AXIS_ANGLED = {
  tick: CHART_X_TICK,
  interval: "preserveStartEnd" as const,
  minTickGap: 12,
  angle: -40,
  textAnchor: "end" as const,
  // Room for long category labels; legend lives outside the SVG now.
  height: 88,
  tickMargin: 12,
  dx: -2,
  dy: 6,
};

/** Soft band behind hovered category — theme-aware via --fg-1 mix. */
const CHART_TOOLTIP_CURSOR = {
  fill: "var(--chart-cursor-fill)",
  stroke: "none",
} as const;

function formatMetric(value: number, format: "short" | "full"): string {
  if (format === "full") {
    return new Intl.NumberFormat(undefined).format(value);
  }
  return new Intl.NumberFormat(undefined, {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

/** Value labels above bars/points — solid fill only (no stroke halo / ghosting). */
const CHART_DATA_LABEL_BASE = {
  position: "top" as const,
  fontSize: 11,
  fontWeight: 600,
  fill: "currentColor",
  stroke: "none",
};

function chartDataLabel(format: "short" | "full") {
  return {
    ...CHART_DATA_LABEL_BASE,
    formatter: (value: number | string) => {
      const n = typeof value === "number" ? value : Number(value);
      return Number.isFinite(n) ? formatMetric(n, format) : String(value ?? "");
    },
  };
}

function chartPlotMargin(opts: {
  showDataLabels: boolean;
}) {
  return {
    top: opts.showDataLabels ? 24 : 8,
    // Room for -40° tick text extending left from the first category.
    right: 12,
    bottom: 4,
    left: 12,
  };
}

function ChartPlotFrame({
  axisXName,
  axisYName,
  legend,
  children,
}: {
  axisXName?: string;
  axisYName?: string;
  legend?: React.ReactNode;
  children: React.ReactElement;
}) {
  return (
    <div className="dashboard-builder__chart-plot">
      <div className="dashboard-builder__chart-plot-row">
        {axisYName ? (
          <span className="dashboard-builder__chart-axis-y">{axisYName}</span>
        ) : null}
        <div className="dashboard-builder__chart-plot-canvas">
          <ResponsiveContainer width="100%" height="100%">
            {children}
          </ResponsiveContainer>
        </div>
      </div>
      {legend ? (
        <div className="dashboard-builder__chart-legend">{legend}</div>
      ) : null}
      {axisXName ? (
        <div className="dashboard-builder__chart-axis-x">{axisXName}</div>
      ) : null}
    </div>
  );
}

function ChartSeriesLegend({
  items,
}: {
  items: Array<{ key: string; label: string }>;
}) {
  if (items.length === 0) return null;
  return (
    <ul className="dashboard-builder__chart-legend-list">
      {items.map((item, index) => (
        <li key={item.key}>
          <span
            className="dashboard-builder__chart-legend-swatch"
            style={{ background: CHART_COLORS[index % CHART_COLORS.length] }}
            aria-hidden
          />
          <span className="dashboard-builder__chart-legend-label">{item.label}</span>
        </li>
      ))}
    </ul>
  );
}

function chartYDomain(
  rangeMin: number | null | undefined,
  rangeMax: number | null | undefined,
  padForLabels: boolean,
): [
  number | "auto",
  number | "auto" | ((dataMax: number) => number),
] {
  const min = rangeMin ?? ("auto" as const);
  if (rangeMax != null) {
    return [min, rangeMax];
  }
  if (padForLabels) {
    return [
      min,
      (dataMax: number) => {
        if (!Number.isFinite(dataMax) || dataMax <= 0) return 1;
        return dataMax * 1.18;
      },
    ];
  }
  return [min, "auto"];
}

function DashboardChartTooltip({
  active,
  payload,
  label,
  numberFormat = "short",
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number | string; color?: string }>;
  label?: string | number;
  numberFormat?: "short" | "full";
}) {
  if (!active || !payload?.length) return null;

  return (
    <div className="dashboard-builder__chart-tooltip">
      {label != null && String(label).length > 0 ? (
        <div className="dashboard-builder__chart-tooltip-label">
          {formatChartAxisLabel(label)}
        </div>
      ) : null}
      <ul className="dashboard-builder__chart-tooltip-list">
        {payload.map((entry, index) => {
          const raw = entry.value;
          const n = typeof raw === "number" ? raw : Number(raw);
          const display =
            raw == null || raw === ""
              ? "—"
              : Number.isFinite(n)
                ? formatMetric(n, numberFormat)
                : String(raw);
          return (
            <li key={`${entry.name ?? "value"}-${index}`}>
              <span
                className="dashboard-builder__chart-tooltip-swatch"
                style={{ background: entry.color ?? "var(--accent)" }}
                aria-hidden
              />
              <span className="dashboard-builder__chart-tooltip-name">
                {entry.name ?? "value"}
              </span>
              <span className="dashboard-builder__chart-tooltip-value">
                {display}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function formatViewEmbedCell(
  record: PilotRecordListItem,
  apiName: string,
  field: SchemaFieldDefinition | undefined,
): string {
  if (apiName === "created_at") {
    return formatSchemaDate(record.createdAt) || "—";
  }
  if (apiName === "updated_at") {
    return formatSchemaDate(record.updatedAt) || "—";
  }
  if (apiName === "created_by") {
    return record.createdByLabel?.trim() || record.createdBy || "—";
  }
  if (apiName === "updated_by") {
    return record.updatedByLabel?.trim() || record.updatedBy || "—";
  }
  return formatCellValue(record, apiName, field);
}

function isValidHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function ChartWidgetRenderer({
  config,
}: {
  config: ChartConfiguration;
}) {
  const t = useTranslations("Dashboards");
  const [data, setData] = React.useState<ChartWidgetData | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  const configKey = React.useMemo(() => JSON.stringify(config), [config]);

  React.useEffect(() => {
    let cancelled = false;
    if (!config.sourceSchemaId) {
      setData(null);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    void (async () => {
      const result = await fetchChartWidgetDataAction({ configuration: config });
      if (cancelled) return;
      setLoading(false);
      if (!result.ok) {
        setError(result.error);
        setData(null);
        return;
      }
      setData(result.data);
    })();

    return () => {
      cancelled = true;
    };
    // configKey captures meaningful config changes without identity churn
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [configKey]);

  if (!config.sourceSchemaId) {
    return (
      <div className="dashboard-builder__placeholder">{t("pickSource")}</div>
    );
  }

  if (loading) {
    return (
      <div className="dashboard-builder__placeholder">{t("loadingChart")}</div>
    );
  }

  if (error) {
    return <div className="dashboard-builder__placeholder">{error}</div>;
  }

  if (!data || (data.series.length === 0 && data.metricValue == null)) {
    return (
      <div className="dashboard-builder__placeholder">{t("noChartData")}</div>
    );
  }

  if (data.chartType === "aggregate" || data.chartType === "gauge") {
    const value = data.metricValue ?? data.series[0]?.value ?? 0;
    const formatted = `${config.prefix ?? ""}${formatMetric(value, config.numberFormat)}${config.suffix ?? ""}`;
    const min = config.rangeMin ?? 0;
    const max = config.rangeMax != null && config.rangeMax > min ? config.rangeMax : Math.max(value, min + 1);
    const pct = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));

    if (data.chartType === "gauge") {
      return (
        <div className="dashboard-builder__metric dashboard-builder__gauge">
          <div
            className="dashboard-builder__gauge-ring"
            style={{
              background: `conic-gradient(var(--accent) ${pct}%, var(--border-1) 0)`,
            }}
            aria-hidden
          >
            <div className="dashboard-builder__gauge-center">
              <div className="dashboard-builder__metric-value">{formatted}</div>
            </div>
          </div>
          <div className="dashboard-builder__metric-label">
            {data.metricLabel || t("metric")}
          </div>
        </div>
      );
    }

    return (
      <div className="dashboard-builder__metric">
        <div className="dashboard-builder__metric-value">{formatted}</div>
        <div className="dashboard-builder__metric-label">
          {data.metricLabel || t("metric")}
        </div>
      </div>
    );
  }

  const showX = config.axisNameDisplay === "x" || config.axisNameDisplay === "both";
  const showY = config.axisNameDisplay === "y" || config.axisNameDisplay === "both";
  const axisXName =
    showX && data.axisXLabel?.trim() ? data.axisXLabel.trim() : undefined;
  const axisYName =
    showY && (data.axisYLabel ?? data.metricLabel)?.trim()
      ? (data.axisYLabel ?? data.metricLabel)!.trim()
      : undefined;
  const groups = data.seriesGroups ?? [];
  const stacked = Boolean(config.stacked && groups.length > 0);
  const showLegend = groups.length > 0 && Boolean(config.displayLegend);
  // Value labels always on for bar/line/pie — no style toggle.
  const showDataLabels = true;

  const stackedRows =
    groups.length > 0
      ? (() => {
          const names = Array.from(
            new Set(groups.flatMap((g) => g.points.map((p) => p.name))),
          );
          return names.map((name) => {
            const row: Record<string, string | number> = { name };
            for (const g of groups) {
              row[g.key] = g.points.find((p) => p.name === name)?.value ?? 0;
            }
            return row;
          });
        })()
      : [];

  if (data.chartType === "pie") {
    const slices = config.hideEmptyCategory
      ? data.series.filter((s) => s.value !== 0)
      : data.series;
    const center =
      config.showCenterMetric && slices.length > 0
        ? slices.reduce((sum, s) => sum + s.value, 0)
        : null;
    const showPieLegend = Boolean(config.displayLegend) && slices.length > 0;
    const pieData = slices.map((slice) => ({
      ...slice,
      name: formatChartCategoryLabel(slice.name),
    }));

    return (
      <div className="dashboard-builder__pie">
        <div className="dashboard-builder__pie-canvas">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
              <Pie
                data={pieData}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={config.showCenterMetric ? "42%" : 0}
                outerRadius="72%"
                paddingAngle={pieData.length > 1 ? 1 : 0}
                label={false}
              >
                {pieData.map((_, index) => (
                  <Cell
                    key={`slice-${index}`}
                    fill={CHART_COLORS[index % CHART_COLORS.length]}
                  />
                ))}
              </Pie>
              <Tooltip
                content={
                  <DashboardChartTooltip numberFormat={config.numberFormat} />
                }
                cursor={CHART_TOOLTIP_CURSOR}
              />
            </PieChart>
          </ResponsiveContainer>
          {center != null ? (
            <div className="dashboard-builder__pie-center">
              {formatMetric(center, config.numberFormat)}
            </div>
          ) : null}
        </div>
        {showPieLegend ? (
          <ul className="dashboard-builder__pie-legend">
            {pieData.map((slice, index) => (
              <li key={`${slice.key ?? slice.name}-${index}`}>
                <span
                  className="dashboard-builder__pie-legend-swatch"
                  style={{
                    background: CHART_COLORS[index % CHART_COLORS.length],
                  }}
                  aria-hidden
                />
                <span className="dashboard-builder__pie-legend-label">
                  {slice.name}
                </span>
                {showDataLabels ? (
                  <span className="dashboard-builder__pie-legend-value">
                    {formatMetric(slice.value, config.numberFormat)}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    );
  }

  const seriesLegend =
    showLegend ? (
      <ChartSeriesLegend
        items={groups.map((g) => ({ key: g.key, label: g.label }))}
      />
    ) : undefined;

  if (data.chartType === "line") {
    return (
      <ChartPlotFrame
        axisXName={axisXName}
        axisYName={axisYName}
        legend={seriesLegend}
      >
        <LineChart
          data={stacked ? stackedRows : data.series}
          margin={chartPlotMargin({
            showDataLabels: showDataLabels,
          })}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border-1)" />
          <XAxis
            dataKey="name"
            tickFormatter={formatChartAxisLabel}
            {...CHART_X_AXIS_ANGLED}
          />
          <YAxis
            tick={{ fontSize: 11, fill: "var(--fg-3)" }}
            tickFormatter={(value) =>
              formatMetric(Number(value), config.numberFormat)
            }
            domain={chartYDomain(
              config.rangeMin,
              config.rangeMax,
              showDataLabels,
            )}
          />
          <Tooltip
            content={
              <DashboardChartTooltip numberFormat={config.numberFormat} />
            }
            cursor={CHART_TOOLTIP_CURSOR}
          />
          {groups.length > 0
            ? groups.map((g, index) => (
                <Line
                  key={g.key}
                  type="monotone"
                  dataKey={g.key}
                  name={g.label}
                  stroke={CHART_COLORS[index % CHART_COLORS.length]}
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  label={
                    showDataLabels
                      ? chartDataLabel(config.numberFormat)
                      : undefined
                  }
                />
              ))
            : (
                <Line
                  type="monotone"
                  dataKey="value"
                  name={axisYName || data.axisYLabel || "value"}
                  stroke={CHART_COLORS[0]}
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  label={
                    showDataLabels
                      ? chartDataLabel(config.numberFormat)
                      : undefined
                  }
                />
              )}
        </LineChart>
      </ChartPlotFrame>
    );
  }

  return (
    <ChartPlotFrame
      axisXName={axisXName}
      axisYName={axisYName}
      legend={seriesLegend}
    >
      <BarChart
        data={stacked || groups.length > 0 ? stackedRows : data.series}
        margin={chartPlotMargin({
          showDataLabels: showDataLabels,
        })}
      >
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-1)" />
        <XAxis
          dataKey="name"
          tickFormatter={formatChartAxisLabel}
          {...CHART_X_AXIS_ANGLED}
        />
        <YAxis
          tick={{ fontSize: 11, fill: "var(--fg-3)" }}
          tickFormatter={(value) =>
            formatMetric(Number(value), config.numberFormat)
          }
          domain={chartYDomain(
            config.rangeMin,
            config.rangeMax,
            showDataLabels,
          )}
        />
        <Tooltip
          content={
            <DashboardChartTooltip numberFormat={config.numberFormat} />
          }
          cursor={CHART_TOOLTIP_CURSOR}
        />
        {groups.length > 0
          ? groups.map((g, index) => (
              <Bar
                key={g.key}
                dataKey={g.key}
                name={g.label}
                stackId={stacked ? "stack" : undefined}
                fill={CHART_COLORS[index % CHART_COLORS.length]}
                radius={[2, 2, 0, 0]}
                label={
                  showDataLabels && !stacked
                    ? chartDataLabel(config.numberFormat)
                    : undefined
                }
              />
            ))
          : (
              <Bar
                dataKey="value"
                name={axisYName || data.axisYLabel || "value"}
                fill={CHART_COLORS[0]}
                radius={[2, 2, 0, 0]}
                label={
                  showDataLabels
                    ? chartDataLabel(config.numberFormat)
                    : undefined
                }
              />
            )}
      </BarChart>
    </ChartPlotFrame>
  );
}

function ViewWidgetBody({
  config,
}: {
  config: ViewConfiguration;
}) {
  const t = useTranslations("Dashboards");
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = React.useState(0);
  const [cache, setCache] = React.useState<{
    key: string;
    payload: {
      title: string;
      columns: string[];
      fields: Array<{ apiName: string; name: string; type: string }>;
      records: PilotRecordListItem[];
    } | null;
    error: string | null;
  } | null>(null);

  const loadKey = React.useMemo(
    () =>
      JSON.stringify({
        viewId: config.viewId,
        columns: config.columns ?? null,
        filterGroup: config.filterGroup ?? null,
        sortField: config.sortField ?? null,
        sortDir: config.sortDir ?? "asc",
        limit: config.limit ?? 25,
      }),
    [
      config.viewId,
      config.columns,
      config.filterGroup,
      config.sortField,
      config.sortDir,
      config.limit,
    ],
  );

  const payload = config.viewId && cache?.key === loadKey ? cache.payload : null;
  const error =
    config.viewId && cache?.key === loadKey ? cache.error : null;
  const loading = Boolean(config.viewId) && cache?.key !== loadKey;

  React.useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) {
        setContainerWidth(entry.contentRect.width);
      }
    });
    ro.observe(el);
    // Initial measure in observer callback path — schedule to avoid sync setState-in-effect.
    const raf = requestAnimationFrame(() => {
      setContainerWidth(el.clientWidth);
    });
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  React.useEffect(() => {
    if (!config.viewId) {
      return;
    }

    let cancelled = false;
    const key = loadKey;
    void loadViewWidgetDataAction({
      viewId: config.viewId,
      columns: config.columns,
      filterGroup: config.filterGroup,
      sortField: config.sortField,
      sortDir: config.sortDir,
      limit: config.limit,
    }).then((result) => {
      if (cancelled) return;
      if (!result.ok) {
        setCache({ key, payload: null, error: result.error });
        return;
      }
      setCache({
        key,
        error: null,
        payload: {
          title: result.title,
          columns: result.columns,
          fields: result.fields,
          records: result.records,
        },
      });
    });

    return () => {
      cancelled = true;
    };
  }, [loadKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const fieldByApi = React.useMemo(() => {
    const map = new Map<string, SchemaFieldDefinition>();
    for (const field of payload?.fields ?? []) {
      map.set(field.apiName, {
        name: field.name,
        apiName: field.apiName,
        type: field.type,
        maxLength: null,
        createdBy: "system",
        updatedBy: "system",
        createdAt: "",
        updatedAt: "",
      });
    }
    for (const field of buildDashboardSystemFields({
      created: t("systemFieldCreated"),
      createdBy: t("systemFieldCreatedBy"),
      lastModified: t("systemFieldLastModified"),
      lastModifiedBy: t("systemFieldLastModifiedBy"),
    })) {
      if (!map.has(field.apiName)) {
        map.set(field.apiName, {
          name: field.name,
          apiName: field.apiName,
          type: field.type,
          maxLength: null,
          createdBy: "system",
          updatedBy: "system",
          createdAt: "",
          updatedAt: "",
        });
      }
    }
    return map;
  }, [payload?.fields, t]);

  const visibleColumns = React.useMemo(() => {
    const columns = payload?.columns?.length ? payload.columns : ["name"];
    if (containerWidth <= 0) {
      return columns.slice(0, 1);
    }
    const maxCols = Math.max(1, Math.floor(containerWidth / VIEW_COL_MIN_PX));
    return columns.slice(0, maxCols);
  }, [payload, containerWidth]);

  const groupedRows = React.useMemo(() => {
    const records = payload?.records ?? [];
    const groupBy = config.groupByField?.trim() || null;
    if (!groupBy) {
      return [{ key: "__all__", label: null as string | null, records }];
    }
    const groups = new Map<string, PilotRecordListItem[]>();
    for (const record of records) {
      const label =
        formatViewEmbedCell(record, groupBy, fieldByApi.get(groupBy)) || "—";
      const list = groups.get(label) ?? [];
      list.push(record);
      groups.set(label, list);
    }
    return Array.from(groups.entries()).map(([label, groupRecords]) => ({
      key: label,
      label,
      records: groupRecords,
    }));
  }, [payload, config.groupByField, fieldByApi]);

  if (!config.viewId) {
    return (
      <div ref={containerRef} className="dashboard-builder__view-embed">
        <div className="dashboard-builder__placeholder">{t("selectView")}</div>
      </div>
    );
  }

  if (loading) {
    return (
      <div ref={containerRef} className="dashboard-builder__view-embed">
        <div className="dashboard-builder__placeholder">{t("loadingView")}</div>
      </div>
    );
  }

  if (error || !payload) {
    return (
      <div ref={containerRef} className="dashboard-builder__view-embed">
        <div className="dashboard-builder__placeholder">
          {error || t("viewLoadFailed")}
        </div>
      </div>
    );
  }

  if (payload.records.length === 0) {
    return (
      <div ref={containerRef} className="dashboard-builder__view-embed">
        <div className="dashboard-builder__placeholder">{t("viewEmpty")}</div>
      </div>
    );
  }

  const colSpan = Math.max(visibleColumns.length, 1);

  return (
    <div ref={containerRef} className="dashboard-builder__view-embed">
      <table className="dashboard-builder__view-table">
        <thead>
          <tr>
            {visibleColumns.map((apiName) => (
              <th key={apiName}>
                {fieldByApi.get(apiName)?.name ??
                  (apiName === "name" ? t("nameColumn") : apiName)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {groupedRows.map((group) => (
            <React.Fragment key={group.key}>
              {group.label != null ? (
                <tr className="dashboard-builder__view-group">
                  <td colSpan={colSpan}>
                    <span className="dashboard-builder__view-group-label">
                      {group.label}
                    </span>
                    <span className="dashboard-builder__view-group-count">
                      {group.records.length}
                    </span>
                  </td>
                </tr>
              ) : null}
              {group.records.map((record) => (
                <tr key={record.id}>
                  {visibleColumns.map((apiName) => (
                    <td key={apiName}>
                      {formatViewEmbedCell(
                        record,
                        apiName,
                        fieldByApi.get(apiName),
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </React.Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function IframeWidgetBody({
  config,
  editMode,
  onChange,
}: {
  config: IframeConfiguration;
  editMode: boolean;
  onChange?: (config: IframeConfiguration) => void;
}) {
  const t = useTranslations("Dashboards");
  const [draftUrl, setDraftUrl] = React.useState(config.url);
  const dirty = draftUrl !== config.url;

  React.useEffect(() => {
    setDraftUrl(config.url);
  }, [config.url]);

  const previewUrl = editMode ? (dirty ? draftUrl : config.url) : config.url;
  const valid = isValidHttpUrl(previewUrl);

  return (
    <div className="flex h-full min-h-[10rem] flex-col gap-[length:var(--space-2)]">
      {editMode ? (
        <Input
          value={draftUrl}
          placeholder={t("iframeUrl")}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => setDraftUrl(e.target.value)}
        />
      ) : null}
      {valid ? (
        <iframe
          title={t("iframe")}
          src={previewUrl}
          className="dashboard-builder__iframe"
          sandbox="allow-scripts allow-same-origin allow-forms"
        />
      ) : (
        <div className="dashboard-builder__placeholder">{t("invalidUrl")}</div>
      )}
      {editMode ? (
        <WidgetDraftActions
          dirty={dirty}
          onSave={() =>
            onChange?.({ configurationType: "iframe", url: draftUrl.trim() })
          }
          onCancel={() => setDraftUrl(config.url)}
        />
      ) : null}
    </div>
  );
}

function RichTextWidgetBody({
  config,
  editMode,
  onChange,
}: {
  config: RichTextConfiguration;
  editMode: boolean;
  onChange?: (config: RichTextConfiguration) => void;
}) {
  const t = useTranslations("Dashboards");
  const [draft, setDraft] = React.useState(config.body);
  const dirty = draft !== config.body;

  React.useEffect(() => {
    setDraft(config.body);
  }, [config.body]);

  if (editMode) {
    return (
      <div className="flex h-full min-h-0 flex-col gap-[length:var(--space-2)]">
        <DashboardRichTextEditor
          value={draft}
          onChange={setDraft}
          placeholder={t("richTextSlashHint")}
        />
        <WidgetDraftActions
          dirty={dirty}
          onSave={() =>
            onChange?.({ configurationType: "rich_text", body: draft })
          }
          onCancel={() => setDraft(config.body)}
        />
      </div>
    );
  }

  return <DashboardRichTextView value={config.body} />;
}

type DashboardWidgetCanvasProps = {
  widgets: PageLayoutWidget[];
  selectedWidgetId: string | null;
  editMode?: boolean;
  onSelect: (widgetId: string) => void;
  onRemove?: (widgetId: string) => void;
  onWidgetsChange?: (widgets: PageLayoutWidget[]) => void;
  onWidgetConfigChange?: (
    widgetId: string,
    configuration: WidgetConfiguration,
  ) => void;
  onRequestAdd?: () => void;
};

const GRID_SLOT_COUNT = DASHBOARD_GRID_COLUMNS * DASHBOARD_GRID_BACKDROP_ROWS;

type ActiveGesture =
  | {
      kind: "move";
      widgetId: string;
      pointerId: number;
      grabOffsetX: number;
      grabOffsetY: number;
      origin: GridPosition;
      preview: GridPosition;
    }
  | {
      kind: "resize";
      widgetId: string;
      pointerId: number;
      origin: GridPosition;
      preview: GridPosition;
    };

function DashboardGridBackdrop() {
  return (
    <div className="dashboard-builder__grid-backdrop" aria-hidden>
      {Array.from({ length: GRID_SLOT_COUNT }, (_, index) => (
        <div key={index} className="dashboard-builder__grid-slot" />
      ))}
    </div>
  );
}

function bindPointerGesture(
  pointerId: number,
  onMove: (event: PointerEvent) => void,
  onEnd: (event: PointerEvent) => void,
) {
  const handleMove = (event: PointerEvent) => {
    if (event.pointerId !== pointerId) return;
    event.preventDefault();
    onMove(event);
  };
  const handleEnd = (event: PointerEvent) => {
    if (event.pointerId !== pointerId) return;
    window.removeEventListener("pointermove", handleMove);
    window.removeEventListener("pointerup", handleEnd);
    window.removeEventListener("pointercancel", handleEnd);
    onEnd(event);
  };
  window.addEventListener("pointermove", handleMove);
  window.addEventListener("pointerup", handleEnd);
  window.addEventListener("pointercancel", handleEnd);
}

export function DashboardWidgetCanvas({
  widgets,
  selectedWidgetId,
  editMode = true,
  onSelect,
  onRemove,
  onWidgetsChange,
  onWidgetConfigChange,
  onRequestAdd,
}: DashboardWidgetCanvasProps) {
  const t = useTranslations("Dashboards");
  const canvasRef = React.useRef<HTMLDivElement>(null);
  const [gesture, setGesture] = React.useState<ActiveGesture | null>(null);
  const gestureRef = React.useRef<ActiveGesture | null>(null);
  const widgetsRef = React.useRef(widgets);
  widgetsRef.current = widgets;
  const canLayout = Boolean(editMode && onWidgetsChange);
  const [renamingWidgetId, setRenamingWidgetId] = React.useState<string | null>(
    null,
  );
  const [renamingTitle, setRenamingTitle] = React.useState("");
  const renameInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (!editMode) setRenamingWidgetId(null);
  }, [editMode]);

  React.useEffect(() => {
    if (!renamingWidgetId) return;
    const input = renameInputRef.current;
    if (!input) return;
    input.focus();
    input.select();
  }, [renamingWidgetId]);

  function startRename(widget: PageLayoutWidget) {
    if (!editMode || !onWidgetsChange) return;
    setRenamingWidgetId(widget.id);
    setRenamingTitle(widget.title ?? "");
  }

  function commitRename() {
    if (!renamingWidgetId || !onWidgetsChange) {
      setRenamingWidgetId(null);
      return;
    }
    const nextTitle = renamingTitle.trim() || t("untitledWidget");
    const targetId = renamingWidgetId;
    setRenamingWidgetId(null);
    onWidgetsChange(
      widgetsRef.current.map((widget) =>
        widget.id === targetId
          ? {
              ...widget,
              title: nextTitle,
              updatedAt: new Date().toISOString(),
            }
          : widget,
      ),
    );
  }

  function cancelRename() {
    setRenamingWidgetId(null);
  }

  React.useEffect(() => {
    gestureRef.current = gesture;
  }, [gesture]);

  const displayWidgets = React.useMemo(() => {
    if (!gesture) return widgets;
    return previewWidgetPosition(widgets, gesture.widgetId, gesture.preview);
  }, [widgets, gesture]);

  function commitGesture(next: ActiveGesture | null) {
    if (!next || !onWidgetsChange) {
      setGesture(null);
      gestureRef.current = null;
      return;
    }

    const base = widgetsRef.current;
    const committed =
      next.kind === "move"
        ? moveWidgetOnGrid(
            base,
            next.widgetId,
            next.preview.column,
            next.preview.row,
          )
        : resizeWidgetOnGrid(
            base,
            next.widgetId,
            next.preview.columnSpan,
            next.preview.rowSpan,
          );

    onWidgetsChange(
      committed.map((widget) => ({
        ...widget,
        updatedAt: new Date().toISOString(),
      })),
    );
    setGesture(null);
    gestureRef.current = null;
  }

  function startMove(event: React.PointerEvent, widget: PageLayoutWidget) {
    if (!canLayout || event.button !== 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    event.preventDefault();
    event.stopPropagation();
    onSelect(widget.id);

    const widgetEl = (event.currentTarget as HTMLElement).closest(
      ".dashboard-builder__widget",
    ) as HTMLElement | null;
    if (!widgetEl) return;

    const rect = widgetEl.getBoundingClientRect();
    const next: ActiveGesture = {
      kind: "move",
      widgetId: widget.id,
      pointerId: event.pointerId,
      grabOffsetX: event.clientX - rect.left,
      grabOffsetY: event.clientY - rect.top,
      origin: widget.gridPosition,
      preview: widget.gridPosition,
    };
    gestureRef.current = next;
    setGesture(next);

    bindPointerGesture(
      event.pointerId,
      (pointerEvent) => {
        const current = gestureRef.current;
        if (!current || current.kind !== "move") return;
        const metrics = readCanvasGridMetrics(canvas);
        const topLeftX = pointerEvent.clientX - current.grabOffsetX;
        const topLeftY = pointerEvent.clientY - current.grabOffsetY;
        const cell = clientPointToGridCell(
          topLeftX,
          topLeftY,
          canvas,
          metrics,
        );
        const preview = clampGridPosition({
          ...current.origin,
          column: cell.column,
          row: cell.row,
        });
        if (
          preview.column === current.preview.column &&
          preview.row === current.preview.row
        ) {
          return;
        }
        const updated = { ...current, preview };
        gestureRef.current = updated;
        setGesture(updated);
      },
      () => {
        commitGesture(gestureRef.current);
      },
    );
  }

  function startResize(event: React.PointerEvent, widget: PageLayoutWidget) {
    if (!canLayout || event.button !== 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    event.preventDefault();
    event.stopPropagation();
    onSelect(widget.id);

    const next: ActiveGesture = {
      kind: "resize",
      widgetId: widget.id,
      pointerId: event.pointerId,
      origin: widget.gridPosition,
      preview: widget.gridPosition,
    };
    gestureRef.current = next;
    setGesture(next);

    bindPointerGesture(
      event.pointerId,
      (pointerEvent) => {
        const current = gestureRef.current;
        if (!current || current.kind !== "resize") return;
        const metrics = readCanvasGridMetrics(canvas);
        const cell = clientPointToGridCell(
          pointerEvent.clientX,
          pointerEvent.clientY,
          canvas,
          metrics,
        );
        const preview = clampGridPosition({
          ...current.origin,
          columnSpan: cell.column - current.origin.column + 1,
          rowSpan: cell.row - current.origin.row + 1,
        });
        if (
          preview.columnSpan === current.preview.columnSpan &&
          preview.rowSpan === current.preview.rowSpan
        ) {
          return;
        }
        const updated = { ...current, preview };
        gestureRef.current = updated;
        setGesture(updated);
      },
      () => {
        commitGesture(gestureRef.current);
      },
    );
  }

  if (widgets.length === 0) {
    return (
      <div ref={canvasRef} className="dashboard-builder__canvas">
        {editMode ? <DashboardGridBackdrop /> : null}
        {onRequestAdd ? (
          <button
            type="button"
            className="dashboard-builder__empty"
            onClick={() => onRequestAdd()}
          >
            <span className="dashboard-builder__empty-header">{t("addWidget")}</span>
            <DashboardEmptyWidgetArt className="dashboard-builder__empty-art" />
            <span className="dashboard-builder__empty-copy">
              <span className="dashboard-builder__empty-title">{t("addWidget")}</span>
              <span className="dashboard-builder__empty-hint">{t("addWidgetHint")}</span>
            </span>
          </button>
        ) : (
          <div className="dashboard-builder__empty dashboard-builder__empty--readonly">
            <DashboardEmptyWidgetArt className="dashboard-builder__empty-art" />
            <span className="dashboard-builder__empty-copy">
              <span className="dashboard-builder__empty-title">{t("emptyDashboard")}</span>
            </span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      ref={canvasRef}
      className={cn(
        "dashboard-builder__canvas",
        gesture && "dashboard-builder__canvas--dragging",
      )}
    >
      {editMode ? <DashboardGridBackdrop /> : null}
      {displayWidgets.map((widget) => {
        const { column, columnSpan, row, rowSpan } = widget.gridPosition;
        const selected = widget.id === selectedWidgetId;
        const isActive = gesture?.widgetId === widget.id;
        const source = widgets.find((item) => item.id === widget.id) ?? widget;

        return (
          <div
            key={widget.id}
            role="button"
            tabIndex={0}
            className={cn(
              "dashboard-builder__widget",
              selected && "dashboard-builder__widget--selected",
              isActive && "dashboard-builder__widget--dragging",
            )}
            style={{
              gridColumn: `${column + 1} / span ${columnSpan}`,
              gridRow: `${row + 1} / span ${rowSpan}`,
            }}
            onClick={() => {
              if (gesture) return;
              onSelect(widget.id);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelect(widget.id);
              }
            }}
          >
            <div
              className={cn(
                "dashboard-builder__widget-title",
                canLayout &&
                  renamingWidgetId !== widget.id &&
                  "dashboard-builder__widget-title--draggable",
              )}
              onPointerDown={(event) => {
                const target = event.target as HTMLElement;
                if (target.closest(".dashboard-builder__widget-remove")) return;
                if (target.closest(".dashboard-builder__widget-resize")) return;
                if (target.closest(".dashboard-builder__widget-title-input")) {
                  return;
                }
                if (renamingWidgetId === widget.id) return;
                startMove(event, source);
              }}
            >
              {canLayout ? (
                <span
                  className="dashboard-builder__widget-drag"
                  aria-hidden
                  title={t("dragWidget")}
                >
                  <GripVertical className="size-3.5" />
                </span>
              ) : null}
              {editMode &&
              onWidgetsChange &&
              renamingWidgetId === widget.id ? (
                <input
                  ref={renameInputRef}
                  className="dashboard-builder__widget-title-input"
                  value={renamingTitle}
                  aria-label={t("renameWidget")}
                  onChange={(e) => setRenamingTitle(e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  onPointerDown={(e) => e.stopPropagation()}
                  onBlur={() => commitRename()}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      commitRename();
                    } else if (e.key === "Escape") {
                      e.preventDefault();
                      cancelRename();
                    }
                  }}
                />
              ) : (
                <span
                  className={cn(
                    "dashboard-builder__widget-title-text",
                    editMode &&
                      onWidgetsChange &&
                      "dashboard-builder__widget-title-text--editable",
                  )}
                  title={
                    editMode && onWidgetsChange
                      ? t("renameWidgetHint")
                      : undefined
                  }
                  onDoubleClick={(e) => {
                    if (!editMode || !onWidgetsChange) return;
                    e.stopPropagation();
                    e.preventDefault();
                    startRename(widget);
                  }}
                >
                  {widget.title || t("untitledWidget")}
                </span>
              )}
              {editMode && onRemove ? (
                <button
                  type="button"
                  className="dashboard-builder__widget-remove"
                  aria-label={t("removeWidget")}
                  title={t("removeWidget")}
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemove(widget.id);
                  }}
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <Trash2 className="size-3.5" aria-hidden />
                </button>
              ) : null}
            </div>
            <div className="dashboard-builder__widget-body">
              {widget.configuration.configurationType === "graph" ? (
                <ChartWidgetRenderer config={widget.configuration} />
              ) : null}
              {widget.configuration.configurationType === "view" ? (
                <ViewWidgetBody config={widget.configuration} />
              ) : null}
              {widget.configuration.configurationType === "iframe" ? (
                <IframeWidgetBody
                  config={widget.configuration}
                  editMode={editMode}
                  onChange={(configuration) =>
                    onWidgetConfigChange?.(widget.id, configuration)
                  }
                />
              ) : null}
              {widget.configuration.configurationType === "rich_text" ? (
                <RichTextWidgetBody
                  config={widget.configuration}
                  editMode={editMode}
                  onChange={(configuration) =>
                    onWidgetConfigChange?.(widget.id, configuration)
                  }
                />
              ) : null}
            </div>
            {canLayout ? (
              <button
                type="button"
                className="dashboard-builder__widget-resize"
                aria-label={t("resizeWidget")}
                title={t("resizeWidget")}
                onPointerDown={(event) => startResize(event, source)}
                onClick={(event) => event.stopPropagation()}
              />
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
