"use client";

import * as React from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Eye,
  EyeOff,
  X,
} from "lucide-react";
import { useTranslations } from "next-intl";

import {
  listStandardViewsForWidgetAction,
  loadViewWidgetMetaAction,
} from "@/app/[locale]/dashboard/views/dashboard-actions";
import { buildDashboardSystemFields } from "@/lib/dashboards/system-fields";
import type { ViewConfiguration } from "@/lib/dashboards/types";
import { DashboardCompactSelect } from "@/components/dashboards/dashboard-compact-select";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type ViewFieldMeta = {
  apiName: string;
  name: string;
  type: string;
  selectOptions?: Array<{ apiName: string; label: string }>;
};

type DashboardViewSettingsProps = {
  title: string;
  config: ViewConfiguration;
  onTitleChange: (title: string) => void;
  onChange: (config: ViewConfiguration) => void;
  onOpenFilter: () => void;
  onMetaLoaded?: (meta: {
    schemaId: string;
    schemaName: string;
    fields: ViewFieldMeta[];
  } | null) => void;
  onSaveWidget?: () => void;
};

const LIMIT_OPTIONS = [5, 10, 25, 50] as const;

function SettingsRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="dashboard-builder__settings-row">
      <span className="dashboard-builder__settings-label">{label}</span>
      <div>{children}</div>
    </div>
  );
}

function labelForApiName(
  apiName: string,
  fieldByApi: Map<string, ViewFieldMeta>,
  nameColumn: string,
): string {
  if (apiName === "name") return nameColumn;
  return fieldByApi.get(apiName)?.name ?? apiName;
}

export function DashboardViewSettings({
  title,
  config,
  onTitleChange,
  onChange,
  onOpenFilter,
  onMetaLoaded,
  onSaveWidget,
}: DashboardViewSettingsProps) {
  const t = useTranslations("Dashboards");
  const [views, setViews] = React.useState<Array<{ id: string; title: string }>>(
    [],
  );
  const [loadingViews, setLoadingViews] = React.useState(true);
  const [metaCache, setMetaCache] = React.useState<{
    viewId: string;
    fields: ViewFieldMeta[];
    defaultColumns: string[];
  } | null>(null);
  const [fieldsOpen, setFieldsOpen] = React.useState(Boolean(config.viewId));
  const [hiddenOpen, setHiddenOpen] = React.useState(true);
  const [fieldsOpenForViewId, setFieldsOpenForViewId] = React.useState(
    config.viewId,
  );

  // Keep fields panel open when the selected standard view changes.
  if (config.viewId !== fieldsOpenForViewId) {
    setFieldsOpenForViewId(config.viewId);
    setFieldsOpen(Boolean(config.viewId));
  }

  const metaMatchesView = metaCache?.viewId === config.viewId;
  const metaLoading = Boolean(config.viewId) && !metaMatchesView;

  const fields = React.useMemo(() => {
    const metaFields = metaMatchesView ? (metaCache?.fields ?? []) : [];
    const system = buildDashboardSystemFields({
      created: t("systemFieldCreated"),
      createdBy: t("systemFieldCreatedBy"),
      lastModified: t("systemFieldLastModified"),
      lastModifiedBy: t("systemFieldLastModifiedBy"),
    }).map((f) => ({
      apiName: f.apiName,
      name: f.name,
      type: f.type,
    }));
    const seen = new Set(metaFields.map((f) => f.apiName));
    const base = metaFields.map((f) =>
      f.apiName === "name" ? { ...f, name: t("nameColumn") } : f,
    );
    return [...base, ...system.filter((f) => !seen.has(f.apiName))];
  }, [metaCache, metaMatchesView, t]);

  const defaultColumns = metaMatchesView
    ? (metaCache?.defaultColumns ?? [])
    : [];

  React.useEffect(() => {
    let cancelled = false;
    void listStandardViewsForWidgetAction().then((result) => {
      if (cancelled) return;
      if (result.ok) {
        setViews(result.views);
      }
      setLoadingViews(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  React.useEffect(() => {
    if (!config.viewId) {
      onMetaLoaded?.(null);
      return;
    }

    let cancelled = false;
    const viewId = config.viewId;
    void loadViewWidgetMetaAction({ viewId }).then((result) => {
      if (cancelled) return;
      if (result.ok) {
        setMetaCache({
          viewId,
          fields: result.fields,
          defaultColumns: result.defaultColumns,
        });
        const system = buildDashboardSystemFields({
          created: t("systemFieldCreated"),
          createdBy: t("systemFieldCreatedBy"),
          lastModified: t("systemFieldLastModified"),
          lastModifiedBy: t("systemFieldLastModifiedBy"),
        }).map((f) => ({
          apiName: f.apiName,
          name: f.name,
          type: f.type,
        }));
        const seen = new Set(result.fields.map((f) => f.apiName));
        onMetaLoaded?.({
          schemaId: result.schemaId,
          schemaName: result.schemaName,
          fields: [
            ...result.fields,
            ...system.filter((f) => !seen.has(f.apiName)),
          ],
        });
      } else {
        setMetaCache({ viewId, fields: [], defaultColumns: [] });
        onMetaLoaded?.(null);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [config.viewId]); // eslint-disable-line react-hooks/exhaustive-deps

  const activeColumns =
    config.columns && config.columns.length > 0
      ? config.columns
      : defaultColumns;

  const fieldByApi = React.useMemo(() => {
    const map = new Map(fields.map((f) => [f.apiName, f]));
    return map;
  }, [fields]);

  const shownFields: ViewFieldMeta[] = activeColumns.map((apiName) => {
    const known = fieldByApi.get(apiName);
    if (known) return known;
    return {
      apiName,
      name: labelForApiName(apiName, fieldByApi, t("nameColumn")),
      type: "text_short",
    };
  });

  const hiddenFields = fields.filter((f) => !activeColumns.includes(f.apiName));

  const filterCount = config.filterGroup?.rules.length ?? 0;
  const limitOptions = React.useMemo(() => {
    const base = [...LIMIT_OPTIONS] as number[];
    const current = config.limit;
    if (
      typeof current === "number" &&
      Number.isFinite(current) &&
      !base.includes(current)
    ) {
      base.push(current);
      base.sort((a, b) => a - b);
    }
    return base;
  }, [config.limit]);
  const limit =
    typeof config.limit === "number" && Number.isFinite(config.limit)
      ? config.limit
      : 25;

  function patch(partial: Partial<ViewConfiguration>) {
    onChange({
      configurationType: "view",
      viewId: config.viewId,
      layout: config.layout ?? "table",
      columns: config.columns ?? null,
      filterGroup: config.filterGroup ?? null,
      sortField: config.sortField ?? null,
      sortDir: config.sortDir ?? "asc",
      groupByField: config.groupByField ?? null,
      limit: config.limit ?? 25,
      ...partial,
    });
  }

  function setViewId(viewId: string) {
    onChange({
      configurationType: "view",
      viewId,
      layout: "table",
      columns: null,
      filterGroup: null,
      sortField: null,
      sortDir: "asc",
      groupByField: null,
      limit: config.limit ?? 25,
    });
  }

  function setColumns(next: string[]) {
    // Keep at least one column so hide-all does not snap back to defaults.
    patch({ columns: next.length > 0 ? next : ["name"] });
  }

  function hideField(apiName: string) {
    if (activeColumns.length <= 1) return;
    setColumns(activeColumns.filter((c) => c !== apiName));
  }

  function showField(apiName: string) {
    if (activeColumns.includes(apiName)) return;
    setColumns([...activeColumns, apiName]);
  }

  function toggleField(apiName: string) {
    if (activeColumns.includes(apiName)) {
      hideField(apiName);
    } else {
      showField(apiName);
    }
  }

  function moveField(apiName: string, direction: -1 | 1) {
    const index = activeColumns.indexOf(apiName);
    if (index < 0) return;
    const target = index + direction;
    if (target < 0 || target >= activeColumns.length) return;
    const next = [...activeColumns];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item!);
    setColumns(next);
  }

  return (
    <div className="dashboard-builder__sidebar-inner">
      <h3 className="dashboard-builder__section-title" style={{ marginTop: 0 }}>
        {t("viewSettings")}
      </h3>

      <SettingsRow label={t("title")}>
        <Input
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          className="w-full min-w-0"
        />
      </SettingsRow>

      <h4 className="dashboard-builder__section-title">{t("sectionData")}</h4>

      <SettingsRow label={t("source")}>
        <DashboardCompactSelect
          value={config.viewId || "__none__"}
          disabled={loadingViews}
          searchable
          searchPlaceholder={t("searchViews")}
          placeholder={t("selectView")}
          options={[
            { value: "__none__", label: t("selectView") },
            ...views.map((view) => ({ value: view.id, label: view.title })),
          ]}
          onValueChange={(value) =>
            setViewId(value === "__none__" ? "" : value)
          }
        />
      </SettingsRow>

      <div className="dashboard-builder__settings-row dashboard-builder__settings-row--fields">
        <div className="dashboard-builder__fields-header">
          <span className="dashboard-builder__settings-label">{t("fields")}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!config.viewId}
            onClick={() => setFieldsOpen((v) => !v)}
            aria-expanded={fieldsOpen}
          >
            {t("fieldsShown", { count: activeColumns.length })}
            {fieldsOpen ? (
              <ChevronDown className="size-3.5 opacity-70" aria-hidden />
            ) : (
              <ChevronRight className="size-3.5 opacity-70" aria-hidden />
            )}
          </Button>
        </div>

        {fieldsOpen && config.viewId ? (
          <div
            className="dashboard-builder__fields-panel"
            role="group"
            aria-label={t("fields")}
          >
            {metaLoading && fields.length === 0 && shownFields.length === 0 ? (
              <p className="dashboard-builder__fields-empty">{t("loadingView")}</p>
            ) : null}

            <ul className="dashboard-builder__fields-list">
              {shownFields.map((field, index) => (
                <li key={field.apiName} className="dashboard-builder__fields-item">
                  <span className="dashboard-builder__fields-reorder">
                    <button
                      type="button"
                      className="dashboard-builder__fields-move"
                      disabled={index === 0}
                      aria-label={t("moveFieldUp")}
                      onClick={() => moveField(field.apiName, -1)}
                    >
                      <ChevronUp className="size-3.5" aria-hidden />
                    </button>
                    <button
                      type="button"
                      className="dashboard-builder__fields-move"
                      disabled={index === shownFields.length - 1}
                      aria-label={t("moveFieldDown")}
                      onClick={() => moveField(field.apiName, 1)}
                    >
                      <ChevronDown className="size-3.5" aria-hidden />
                    </button>
                  </span>
                  <button
                    type="button"
                    className="dashboard-builder__fields-main"
                    disabled={activeColumns.length <= 1}
                    onClick={() => hideField(field.apiName)}
                  >
                    <span
                      className="dashboard-builder__fields-check dashboard-builder__fields-check--on"
                      aria-hidden
                    >
                      <Check className="size-2.5" strokeWidth={3} />
                    </span>
                    <span className="dashboard-builder__fields-name">{field.name}</span>
                  </button>
                <button
                  type="button"
                  className="dashboard-builder__fields-toggle"
                  aria-label={t("hideField")}
                  disabled={activeColumns.length <= 1}
                  onClick={() => hideField(field.apiName)}
                >
                    <Eye className="size-3.5" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>

            <button
              type="button"
              className="dashboard-builder__fields-hidden-toggle"
              onClick={() => setHiddenOpen((v) => !v)}
            >
              {hiddenOpen ? (
                <ChevronDown className="size-3.5" aria-hidden />
              ) : (
                <ChevronRight className="size-3.5" aria-hidden />
              )}
              {t("hiddenFields")}
              <span className="dashboard-builder__fields-hidden-count">
                {hiddenFields.length}
              </span>
            </button>

            {hiddenOpen ? (
              <div className="dashboard-builder__fields-chips">
                {hiddenFields.length === 0 ? (
                  <p className="dashboard-builder__fields-empty">
                    {t("noHiddenFields")}
                  </p>
                ) : (
                  hiddenFields.map((field) => (
                    <button
                      key={field.apiName}
                      type="button"
                      aria-pressed={false}
                      className={cn("dashboard-builder__fields-chip")}
                      onClick={() => toggleField(field.apiName)}
                    >
                      <span
                        className="dashboard-builder__fields-check"
                        aria-hidden
                      >
                        <EyeOff className="size-2.5" />
                      </span>
                      {field.name}
                    </button>
                  ))
                )}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <SettingsRow label={t("filter")}>
        <div
          className={cn(
            "dashboard-builder__filter-control",
            filterCount > 0 && "dashboard-builder__filter-control--active",
          )}
        >
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!config.viewId}
            className={cn(
              "dashboard-builder__filter-btn",
              filterCount > 0 && "dashboard-builder__filter-btn--active",
            )}
            onClick={onOpenFilter}
          >
            {filterCount > 0
              ? t("filterCount", { count: filterCount })
              : t("editFilter")}
          </Button>
          {filterCount > 0 ? (
            <button
              type="button"
              className="dashboard-builder__filter-clear"
              aria-label={t("clearFilter")}
              disabled={!config.viewId}
              onClick={() => patch({ filterGroup: null })}
            >
              <X className="size-3" strokeWidth={2.5} aria-hidden />
            </button>
          ) : null}
        </div>
      </SettingsRow>

      <SettingsRow label={t("sort")}>
        <div className="dashboard-builder__settings-stack">
          <DashboardCompactSelect
            value={config.sortField || "__none__"}
            disabled={!config.viewId || (metaLoading && fields.length === 0)}
            searchable
            searchPlaceholder={t("searchFields")}
            placeholder={t("selectField")}
            options={[
              { value: "__none__", label: t("none") },
              ...fields.map((field) => ({
                value: field.apiName,
                label: field.name,
              })),
            ]}
            onValueChange={(value) =>
              patch({
                sortField: value === "__none__" ? null : value,
              })
            }
          />
          <Select
            value={config.sortDir === "desc" ? "desc" : "asc"}
            disabled={!config.sortField}
            onValueChange={(value) =>
              patch({ sortDir: value === "desc" ? "desc" : "asc" })
            }
          >
            <SelectTrigger size="sm" className="w-full min-w-0">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="asc">{t("sortAsc")}</SelectItem>
              <SelectItem value="desc">{t("sortDesc")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </SettingsRow>

      <SettingsRow label={t("groupBy")}>
        <DashboardCompactSelect
          value={config.groupByField || "__none__"}
          disabled={!config.viewId || (metaLoading && fields.length === 0)}
          searchable
          searchPlaceholder={t("searchFields")}
          placeholder={t("none")}
          options={[
            { value: "__none__", label: t("none") },
            ...fields.map((field) => ({
              value: field.apiName,
              label: field.name,
            })),
          ]}
          onValueChange={(value) =>
            patch({
              groupByField: value === "__none__" ? null : value,
            })
          }
        />
      </SettingsRow>

      <SettingsRow label={t("limit")}>
        <Select
          value={String(limit)}
          onValueChange={(value) => patch({ limit: Number(value) })}
        >
          <SelectTrigger size="sm" className="w-full min-w-0">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {limitOptions.map((n) => (
              <SelectItem key={n} value={String(n)}>
                {n}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </SettingsRow>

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
