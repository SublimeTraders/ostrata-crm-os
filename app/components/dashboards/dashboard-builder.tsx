"use client";

/**
 * Required next-intl keys under namespace "Dashboards":
 * title, dashboards, save, cancel, saving, saveFailed, newTab, addWidget,
 * untitledWidget, untitled, pickSource, loadingChart, noChartData, metric,
 * standardViewPlaceholder, viewId, iframe, iframeUrl, invalidUrl,
 * richTextPlaceholder, richTextEmpty, chartSettings, chartType, sectionData,
 * source, selectSource, filter, editFilter, sectionXAxis, field, selectField,
 * granularity, none, sortBy, omitZeros, sectionYAxis, aggregateField,
 * aggregateOp, groupBy, rangeMin, rangeMax, cumulative, sectionStyle, colors,
 * colorsAuto, axisName, dataLabels, legend, numberFormat, formatShort,
 * formatFull, stacked, back, conditions, where, logicAnd, logicOr, logicToggle,
 * noRules, value, addRule, removeRule, widgetChart, widgetView, widgetIframe,
 * widgetRichText, widgetChartDesc, widgetViewDesc, widgetIframeDesc,
 * widgetRichTextDesc, closeSidebar
 */

import * as React from "react";
import { Pencil, Plus, X } from "lucide-react";
import { useTranslations } from "next-intl";

import {
  listSchemasForChartSourceAction,
  saveDashboardBuilderAction,
} from "@/app/[locale]/dashboard/views/dashboard-actions";
import { DashboardAddWidgetPanel } from "@/components/dashboards/dashboard-add-widget-panel";
import {
  DashboardChartSettings,
  type ChartSourceSchema,
} from "@/components/dashboards/dashboard-chart-settings";
import { DashboardFilterPanel } from "@/components/dashboards/dashboard-filter-panel";
import { DashboardViewSettings } from "@/components/dashboards/dashboard-view-settings";
import { DashboardWidgetCanvas } from "@/components/dashboards/dashboard-widget-canvas";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  MAX_DASHBOARD_TABS,
  MAX_WIDGETS_PER_TAB,
} from "@/lib/dashboards/constants";
import {
  buildDashboardSystemFields,
  mergeSchemaFieldsWithSystemFields,
} from "@/lib/dashboards/system-fields";
import type {
  ChartConfiguration,
  DashboardFilterGroup,
  GridPosition,
  PageLayout,
  PageLayoutTab,
  PageLayoutWidget,
  ViewConfiguration,
  WidgetConfiguration,
  WidgetType,
} from "@/lib/dashboards/types";
import { DASHBOARDS_OBJECT_API_NAME } from "@/lib/dashboards/types";
import { cn } from "@/lib/utils";

import "./dashboard-builder.css";

type SidebarMode = "add" | "chart" | "filter" | "view" | null;

type SchemaOption = { id: string; name: string; apiName: string };

export type DashboardBuilderProps = {
  recordId: string;
  initialTitle: string;
  initialLayout: PageLayout;
  schemas: SchemaOption[];
  /** Open directly in edit mode (e.g. newly created dashboard). */
  initialEditing?: boolean;
  onClose: () => void;
  onSaved?: () => void;
};

function collectPersistedIds(layout: PageLayout): Set<string> {
  const ids = new Set<string>();
  for (const tab of layout.tabs) {
    ids.add(tab.id);
    for (const widget of tab.widgets) {
      ids.add(widget.id);
    }
  }
  return ids;
}

function nextGridPosition(widgets: PageLayoutWidget[]): GridPosition {
  if (widgets.length === 0) {
    return { column: 0, columnSpan: 6, row: 0, rowSpan: 4 };
  }
  let maxBottom = 0;
  for (const widget of widgets) {
    const bottom = widget.gridPosition.row + widget.gridPosition.rowSpan;
    if (bottom > maxBottom) maxBottom = bottom;
  }
  return { column: 0, columnSpan: 6, row: maxBottom, rowSpan: 4 };
}

function defaultGraphConfig(firstSchemaId: string): ChartConfiguration {
  return {
    configurationType: "graph",
    chartType: "bar",
    sourceSchemaId: firstSchemaId || "",
    aggregateOp: "count",
    numberFormat: "short",
    displayDataLabels: true,
    sortBy: "position",
    axisNameDisplay: "none",
  };
}

function defaultConfiguration(
  type: WidgetType,
  firstSchemaId: string,
): WidgetConfiguration {
  switch (type) {
    case "graph":
      return defaultGraphConfig(firstSchemaId);
    case "view":
      return {
        configurationType: "view",
        viewId: "",
        layout: "table",
        columns: null,
        filterGroup: null,
        sortField: null,
        sortDir: "asc",
        groupByField: null,
        limit: 25,
      };
    case "iframe":
      return { configurationType: "iframe", url: "" };
    case "rich_text":
      return { configurationType: "rich_text", body: "" };
  }
}

function defaultWidgetTitle(type: WidgetType, t: (key: string) => string): string {
  switch (type) {
    case "graph":
      return t("widgetChart");
    case "view":
      return t("widgetView");
    case "iframe":
      return t("widgetIframe");
    case "rich_text":
      return t("widgetRichText");
  }
}

function updateTabWidgets(
  layout: PageLayout,
  tabId: string,
  updater: (widgets: PageLayoutWidget[]) => PageLayoutWidget[],
): PageLayout {
  return {
    ...layout,
    tabs: layout.tabs.map((tab) =>
      tab.id === tabId ? { ...tab, widgets: updater(tab.widgets) } : tab,
    ),
  };
}

export function DashboardBuilder({
  recordId,
  initialTitle,
  initialLayout,
  schemas,
  initialEditing = false,
  onClose,
  onSaved,
}: DashboardBuilderProps) {
  const t = useTranslations("Dashboards");
  const [title, setTitle] = React.useState(initialTitle);
  const [layout, setLayout] = React.useState<PageLayout>(initialLayout);
  const [editing, setEditing] = React.useState(
    initialEditing ||
      initialLayout.tabs.every((tab) => tab.widgets.length === 0),
  );
  const [activeTabId, setActiveTabId] = React.useState(
    initialLayout.tabs[0]?.id ?? "",
  );
  const [selectedWidgetId, setSelectedWidgetId] = React.useState<string | null>(
    null,
  );
  const [sidebarMode, setSidebarMode] = React.useState<SidebarMode>(null);
  const [renamingTabId, setRenamingTabId] = React.useState<string | null>(null);
  const [renamingTitle, setRenamingTitle] = React.useState("");
  const renameInputRef = React.useRef<HTMLInputElement>(null);
  const [tabPendingDelete, setTabPendingDelete] =
    React.useState<PageLayoutTab | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [chartSchemas, setChartSchemas] = React.useState<ChartSourceSchema[]>(
    [],
  );
  const [viewFilterSchema, setViewFilterSchema] =
    React.useState<ChartSourceSchema | null>(null);
  const persistedIdsRef = React.useRef(collectPersistedIds(initialLayout));
  const snapshotRef = React.useRef({
    title: initialTitle,
    layout: initialLayout,
  });

  const firstSchemaId =
    schemas.find((s) => s.apiName !== DASHBOARDS_OBJECT_API_NAME)?.id ??
    schemas[0]?.id ??
    "";

  const activeTab =
    layout.tabs.find((tab) => tab.id === activeTabId) ?? layout.tabs[0] ?? null;

  const selectedWidget =
    activeTab?.widgets.find((w) => w.id === selectedWidgetId) ?? null;

  const selectedGraphConfig =
    selectedWidget?.configuration.configurationType === "graph"
      ? selectedWidget.configuration
      : null;

  const selectedViewConfig =
    selectedWidget?.configuration.configurationType === "view"
      ? selectedWidget.configuration
      : null;

  const systemFieldLabels = React.useMemo(
    () => ({
      created: t("systemFieldCreated"),
      createdBy: t("systemFieldCreatedBy"),
      lastModified: t("systemFieldLastModified"),
      lastModifiedBy: t("systemFieldLastModifiedBy"),
    }),
    [t],
  );

  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await listSchemasForChartSourceAction();
      if (cancelled || !result.ok) return;
      const systemFields = buildDashboardSystemFields(systemFieldLabels);
      setChartSchemas(
        result.schemas.map((schema) => ({
          ...schema,
          fields: mergeSchemaFieldsWithSystemFields(schema.fields, systemFields),
        })),
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [systemFieldLabels]);

  React.useEffect(() => {
    if (!editing) {
      setSidebarMode(null);
      setSelectedWidgetId(null);
      return;
    }
    if (
      selectedWidget?.configuration.configurationType === "graph" &&
      sidebarMode !== "filter" &&
      sidebarMode !== "add"
    ) {
      setSidebarMode("chart");
    } else if (
      selectedWidget?.configuration.configurationType === "view" &&
      sidebarMode !== "filter" &&
      sidebarMode !== "add"
    ) {
      setSidebarMode("view");
    }
  }, [selectedWidgetId, editing]); // eslint-disable-line react-hooks/exhaustive-deps

  function enterEditMode() {
    snapshotRef.current = { title, layout };
    setEditing(true);
  }

  function cancelEditing() {
    setTitle(snapshotRef.current.title);
    setLayout(snapshotRef.current.layout);
    setSelectedWidgetId(null);
    setSidebarMode(null);
    setRenamingTabId(null);
    setSaveError(null);
    setEditing(false);
  }

  function openAddPanel() {
    if (!editing) {
      snapshotRef.current = { title, layout };
      setEditing(true);
    }
    setSidebarMode("add");
  }

  function beginRenameTab(tab: PageLayoutTab) {
    if (!editing) return;
    setRenamingTabId(tab.id);
    setRenamingTitle(tab.title);
  }

  function commitRenameTab() {
    if (!renamingTabId) return;
    const nextTitle = renamingTitle.trim() || t("newTab");
    setLayout((prev) => ({
      ...prev,
      tabs: prev.tabs.map((tab) =>
        tab.id === renamingTabId
          ? { ...tab, title: nextTitle, updatedAt: new Date().toISOString() }
          : tab,
      ),
    }));
    setRenamingTabId(null);
  }

  function cancelRenameTab() {
    setRenamingTabId(null);
  }

  function requestRemoveTab(tab: PageLayoutTab) {
    if (!editing) return;
    if (layout.tabs.length <= 1) return;
    setTabPendingDelete(tab);
  }

  function confirmRemoveTab() {
    const tab = tabPendingDelete;
    if (!tab) return;
    const remaining = layout.tabs.filter((row) => row.id !== tab.id);
    if (remaining.length === 0) {
      setTabPendingDelete(null);
      return;
    }
    setTabPendingDelete(null);
    setRenamingTabId((id) => (id === tab.id ? null : id));
    setSelectedWidgetId(null);
    setSidebarMode(null);
    setLayout((prev) => ({
      ...prev,
      tabs: prev.tabs.filter((row) => row.id !== tab.id),
    }));
    if (activeTabId === tab.id) {
      setActiveTabId(remaining[0]?.id ?? "");
    }
  }

  React.useEffect(() => {
    if (!renamingTabId) return;
    const input = renameInputRef.current;
    if (!input) return;
    input.focus();
    input.select();
  }, [renamingTabId]);

  function addTab() {
    if (!editing) return;
    if (layout.tabs.length >= MAX_DASHBOARD_TABS) return;
    const now = new Date().toISOString();
    const tab: PageLayoutTab = {
      id: crypto.randomUUID(),
      organizationId: layout.organizationId,
      pageLayoutId: layout.id,
      title: t("newTab"),
      position: layout.tabs.length,
      icon: null,
      layoutMode: "grid",
      widgets: [],
      createdAt: now,
      updatedAt: now,
    };
    setLayout((prev) => ({ ...prev, tabs: [...prev.tabs, tab] }));
    setActiveTabId(tab.id);
    setSelectedWidgetId(null);
    setRenamingTabId(tab.id);
    setRenamingTitle(tab.title);
  }

  function addWidget(type: WidgetType) {
    if (!editing || !activeTab) return;
    if (activeTab.widgets.length >= MAX_WIDGETS_PER_TAB) return;

    const now = new Date().toISOString();
    const configuration = defaultConfiguration(type, firstSchemaId);
    const widget: PageLayoutWidget = {
      id: crypto.randomUUID(),
      organizationId: layout.organizationId,
      pageLayoutTabId: activeTab.id,
      title: defaultWidgetTitle(type, t),
      type,
      sourceSchemaId:
        configuration.configurationType === "graph"
          ? configuration.sourceSchemaId || null
          : null,
      gridPosition: nextGridPosition(activeTab.widgets),
      configuration,
      createdAt: now,
      updatedAt: now,
    };

    setLayout((prev) =>
      updateTabWidgets(prev, activeTab.id, (widgets) => [...widgets, widget]),
    );
    setSelectedWidgetId(widget.id);
    if (type === "graph") {
      setSidebarMode("chart");
    } else if (type === "view") {
      setSidebarMode("view");
    } else {
      setSidebarMode(null);
    }
  }

  function removeWidget(widgetId: string) {
    if (!editing || !activeTab) return;
    setLayout((prev) =>
      updateTabWidgets(prev, activeTab.id, (widgets) =>
        widgets.filter((widget) => widget.id !== widgetId),
      ),
    );
    if (selectedWidgetId === widgetId) {
      setSelectedWidgetId(null);
      setSidebarMode(null);
    }
  }

  function patchSelectedWidget(
    patch: Partial<PageLayoutWidget> & {
      configuration?: WidgetConfiguration;
    },
  ) {
    if (!activeTab || !selectedWidgetId) return;
    setLayout((prev) =>
      updateTabWidgets(prev, activeTab.id, (widgets) =>
        widgets.map((widget) => {
          if (widget.id !== selectedWidgetId) return widget;
          const next = { ...widget, ...patch, updatedAt: new Date().toISOString() };
          if (
            next.configuration.configurationType === "graph" &&
            patch.configuration?.configurationType === "graph"
          ) {
            next.sourceSchemaId = patch.configuration.sourceSchemaId || null;
          }
          return next;
        }),
      ),
    );
  }

  function patchGraphConfig(partial: Partial<ChartConfiguration>) {
    if (!selectedGraphConfig) return;
    patchSelectedWidget({
      configuration: { ...selectedGraphConfig, ...partial },
      sourceSchemaId:
        partial.sourceSchemaId !== undefined
          ? partial.sourceSchemaId || null
          : selectedWidget?.sourceSchemaId ?? null,
    });
  }

  function setFilterGroup(group: DashboardFilterGroup) {
    if (selectedGraphConfig) {
      patchGraphConfig({ filterGroup: group });
      return;
    }
    if (selectedViewConfig) {
      patchSelectedWidget({
        configuration: { ...selectedViewConfig, filterGroup: group },
      });
    }
  }

  async function handleSave() {
    setSaving(true);
    setSaveError(null);
    const persisted = persistedIdsRef.current;

    const result = await saveDashboardBuilderAction({
      recordId,
      title,
      layout: {
        id: layout.id,
        name: title.trim() || t("untitled"),
        tabs: layout.tabs.map((tab, index) => ({
          id: persisted.has(tab.id) ? tab.id : undefined,
          title: tab.title,
          position: index,
          icon: tab.icon,
          widgets: tab.widgets.map((widget) => ({
            id: persisted.has(widget.id) ? widget.id : undefined,
            title: widget.title,
            type: widget.type,
            sourceSchemaId: widget.sourceSchemaId,
            gridPosition: widget.gridPosition,
            configuration: widget.configuration,
          })),
        })),
      },
    });

    setSaving(false);
    if (!result.ok) {
      setSaveError(result.error || t("saveFailed"));
      return;
    }
    persistedIdsRef.current = collectPersistedIds(layout);
    snapshotRef.current = { title, layout };
    setSelectedWidgetId(null);
    setSidebarMode(null);
    setRenamingTabId(null);
    setEditing(false);
    onSaved?.();
  }

  const chartSourceSchema =
    chartSchemas.find((s) => s.id === selectedGraphConfig?.sourceSchemaId) ??
    null;

  return (
    <div
      className={cn(
        "dashboard-builder",
        editing && "dashboard-builder--editing",
      )}
    >
      <header className="dashboard-builder__header">
        <div className="dashboard-builder__breadcrumb">
          <span>{t("dashboards")}</span>
          <span className="dashboard-builder__breadcrumb-sep" aria-hidden>
            /
          </span>
          {editing ? (
            <input
              className="dashboard-builder__title-input"
              value={title}
              aria-label={t("title")}
              onChange={(e) => setTitle(e.target.value)}
            />
          ) : (
            <span className="dashboard-builder__title-text">
              {title.trim() || t("untitled")}
            </span>
          )}
        </div>
        <div className="dashboard-builder__header-actions">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            {t("close")}
          </Button>
        </div>
      </header>

      <div className="dashboard-builder__toolbar">
        <div className="dashboard-builder__tabs" role="tablist">
          {layout.tabs.map((tab) => {
            const isActive = tab.id === activeTab?.id;
            const isRenaming = editing && renamingTabId === tab.id;
            const canRemove = editing && layout.tabs.length > 1;

            return (
              <div
                key={tab.id}
                className={cn(
                  "dashboard-builder__tab",
                  isActive && "dashboard-builder__tab--active",
                  isRenaming && "dashboard-builder__tab--renaming",
                )}
              >
                {isRenaming ? (
                  <input
                    ref={renameInputRef}
                    className="dashboard-builder__tab-input"
                    value={renamingTitle}
                    aria-label={t("renameTab")}
                    onChange={(e) => setRenamingTitle(e.target.value)}
                    onBlur={() => commitRenameTab()}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        commitRenameTab();
                      } else if (e.key === "Escape") {
                        e.preventDefault();
                        cancelRenameTab();
                      }
                    }}
                    onClick={(e) => e.stopPropagation()}
                  />
                ) : (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    className="dashboard-builder__tab-label"
                    title={editing ? t("renameTabHint") : undefined}
                    onClick={() => {
                      setActiveTabId(tab.id);
                      setSelectedWidgetId(null);
                      setSidebarMode(null);
                      if (editing) {
                        beginRenameTab(tab);
                      }
                    }}
                  >
                    {tab.title}
                  </button>
                )}
                {canRemove ? (
                  <button
                    type="button"
                    className="dashboard-builder__tab-remove"
                    aria-label={t("removeTab")}
                    title={t("removeTab")}
                    onClick={(e) => {
                      e.stopPropagation();
                      requestRemoveTab(tab);
                    }}
                  >
                    <X className="size-3" strokeWidth={2.5} aria-hidden />
                  </button>
                ) : null}
              </div>
            );
          })}
          {editing ? (
            <>
              <button
                type="button"
                className="dashboard-builder__tab"
                onClick={addTab}
                disabled={layout.tabs.length >= MAX_DASHBOARD_TABS}
              >
                <Plus className="size-3.5" />
                {t("newTab")}
              </button>
              <button
                type="button"
                className="dashboard-builder__tab"
                onClick={openAddPanel}
              >
                <Plus className="size-3.5" />
                {t("addWidget")}
              </button>
            </>
          ) : activeTab && activeTab.widgets.length === 0 ? (
            <button
              type="button"
              className="dashboard-builder__tab"
              onClick={openAddPanel}
            >
              <Plus className="size-3.5" />
              {t("addWidget")}
            </button>
          ) : null}
        </div>

        <div className="dashboard-builder__dashboard-actions">
          {saveError ? (
            <span className="text-[length:var(--text-xs)] text-[var(--danger, #b91c1c)]">
              {saveError}
            </span>
          ) : null}
          {editing ? (
            <>
              <span className="dashboard-builder__edit-badge">{t("editingBadge")}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={cancelEditing}
              >
                {t("cancel")}
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={saving}
                onClick={() => void handleSave()}
              >
                {saving ? t("saving") : t("save")}
              </Button>
            </>
          ) : (
            <Button type="button" size="sm" onClick={enterEditMode}>
              <Pencil className="size-3.5" aria-hidden />
              {t("edit")}
            </Button>
          )}
        </div>
      </div>

      <div className="dashboard-builder__body">
        <div className="dashboard-builder__main">
          {activeTab ? (
            <DashboardWidgetCanvas
              widgets={activeTab.widgets}
              selectedWidgetId={editing ? selectedWidgetId : null}
              editMode={editing}
              onSelect={(widgetId) => {
                if (!editing) return;
                setSelectedWidgetId(widgetId);
                const widget = activeTab.widgets.find((w) => w.id === widgetId);
                if (widget?.configuration.configurationType === "graph") {
                  setSidebarMode("chart");
                } else if (widget?.configuration.configurationType === "view") {
                  setSidebarMode("view");
                } else {
                  setSidebarMode(null);
                }
              }}
              onRemove={editing ? removeWidget : undefined}
              onWidgetsChange={
                editing
                  ? (nextWidgets) => {
                      setLayout((prev) =>
                        updateTabWidgets(prev, activeTab.id, () => nextWidgets),
                      );
                    }
                  : undefined
              }
              onWidgetConfigChange={
                editing
                  ? (widgetId, configuration) => {
                      setLayout((prev) =>
                        updateTabWidgets(prev, activeTab.id, (widgets) =>
                          widgets.map((widget) =>
                            widget.id === widgetId
                              ? {
                                  ...widget,
                                  configuration,
                                  updatedAt: new Date().toISOString(),
                                }
                              : widget,
                          ),
                        ),
                      );
                    }
                  : undefined
              }
              onRequestAdd={openAddPanel}
            />
          ) : null}
        </div>

        {editing && sidebarMode ? (
          <aside className="dashboard-builder__sidebar">
            <div className="flex items-center justify-end border-b border-[var(--border-1)] px-[length:var(--space-2)] py-[length:var(--space-1)]">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={t("closeSidebar")}
                onClick={() => setSidebarMode(null)}
              >
                <X className="size-4" />
              </Button>
            </div>
            {sidebarMode === "add" ? (
              <DashboardAddWidgetPanel onPick={addWidget} />
            ) : null}
            {sidebarMode === "chart" && selectedGraphConfig ? (
              <DashboardChartSettings
                title={selectedWidget?.title ?? ""}
                config={selectedGraphConfig}
                schemas={chartSchemas}
                onTitleChange={(nextTitle) =>
                  patchSelectedWidget({ title: nextTitle })
                }
                onChange={patchGraphConfig}
                onOpenFilter={() => setSidebarMode("filter")}
                onSaveWidget={() => setSidebarMode(null)}
              />
            ) : null}
            {sidebarMode === "filter" && selectedGraphConfig ? (
              <DashboardFilterPanel
                group={selectedGraphConfig.filterGroup}
                schema={chartSourceSchema}
                onBack={() => setSidebarMode("chart")}
                onChange={setFilterGroup}
              />
            ) : null}
            {sidebarMode === "filter" &&
            selectedViewConfig &&
            !selectedGraphConfig ? (
              <DashboardFilterPanel
                group={selectedViewConfig.filterGroup}
                schema={viewFilterSchema}
                onBack={() => setSidebarMode("view")}
                onChange={setFilterGroup}
              />
            ) : null}
            {sidebarMode === "view" && selectedViewConfig && selectedWidget ? (
              <DashboardViewSettings
                title={selectedWidget.title}
                config={selectedViewConfig}
                onTitleChange={(nextTitle) =>
                  patchSelectedWidget({ title: nextTitle })
                }
                onMetaLoaded={(meta) => {
                  if (!meta) {
                    setViewFilterSchema(null);
                    return;
                  }
                  setViewFilterSchema({
                    id: meta.schemaId,
                    name: meta.schemaName,
                    apiName: "",
                    fields: meta.fields,
                  });
                }}
                onChange={(configuration: ViewConfiguration) =>
                  patchSelectedWidget({
                    configuration,
                    sourceSchemaId:
                      viewFilterSchema?.id ??
                      selectedWidget.sourceSchemaId ??
                      null,
                  })
                }
                onOpenFilter={() => setSidebarMode("filter")}
                onSaveWidget={() => setSidebarMode(null)}
              />
            ) : null}
          </aside>
        ) : null}
      </div>

      <ConfirmDialog
        open={tabPendingDelete !== null}
        title={t("removeTabTitle")}
        description={
          tabPendingDelete
            ? t("removeTabBody", { title: tabPendingDelete.title })
            : null
        }
        confirmLabel={t("removeTabConfirm")}
        onClose={() => setTabPendingDelete(null)}
        onConfirm={confirmRemoveTab}
      />
    </div>
  );
}
