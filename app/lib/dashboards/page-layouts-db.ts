import type { SupabaseClient } from "@supabase/supabase-js";

import type {
  AggregateOp,
  AxisNameDisplay,
  AxisSort,
  ChartConfiguration,
  ChartType,
  DashboardFilterGroup,
  DateGranularity,
  GridPosition,
  PageLayout,
  PageLayoutTab,
  PageLayoutWidget,
  WidgetConfiguration,
  WidgetType,
} from "@/lib/dashboards/types";

type LayoutRow = {
  id: string;
  organization_id: string;
  name: string;
  type: string;
  created_at: string;
  updated_at: string;
};

type TabRow = {
  id: string;
  organization_id: string;
  page_layout_id: string;
  title: string;
  position: number;
  icon: string | null;
  layout_mode: string;
  created_at: string;
  updated_at: string;
};

type WidgetRow = {
  id: string;
  organization_id: string;
  page_layout_tab_id: string;
  title: string;
  type: string;
  source_schema_id: string | null;
  grid_position: unknown;
  configuration: unknown;
  created_at: string;
  updated_at: string;
};

export type SavePageLayoutTabPayload = {
  id?: string;
  title: string;
  position: number;
  icon?: string | null;
  widgets: SavePageLayoutWidgetPayload[];
};

export type SavePageLayoutWidgetPayload = {
  id?: string;
  title: string;
  type: WidgetType;
  sourceSchemaId?: string | null;
  gridPosition: GridPosition;
  configuration: WidgetConfiguration;
};

export type SavePageLayoutTreePayload = {
  name: string;
  tabs: SavePageLayoutTabPayload[];
};

const DEFAULT_GRID: GridPosition = {
  column: 0,
  columnSpan: 6,
  row: 0,
  rowSpan: 4,
};

function mapGridPosition(raw: unknown): GridPosition {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_GRID };
  }
  const row = raw as Record<string, unknown>;
  return {
    column: Number(row.column) || 0,
    columnSpan: Number(row.columnSpan) || DEFAULT_GRID.columnSpan,
    row: Number(row.row) || 0,
    rowSpan: Number(row.rowSpan) || DEFAULT_GRID.rowSpan,
  };
}

const CHART_TYPES = new Set<ChartType>([
  "bar",
  "line",
  "pie",
  "gauge",
  "aggregate",
]);

const AXIS_SORTS = new Set<AxisSort>([
  "position",
  "alphabetical",
  "value_asc",
  "value_desc",
  "manual",
]);

function asChartType(value: unknown): ChartType {
  if (value === "aggregate") {
    // Legacy metric type — same data path as gauge; coerce on load.
    return "gauge";
  }
  return typeof value === "string" && CHART_TYPES.has(value as ChartType)
    ? (value as ChartType)
    : "bar";
}

function asAxisSort(value: unknown, fallback: AxisSort): AxisSort {
  return typeof value === "string" && AXIS_SORTS.has(value as AxisSort)
    ? (value as AxisSort)
    : fallback;
}

function asDateGranularity(value: unknown): DateGranularity | null {
  const allowed: DateGranularity[] = [
    "day",
    "week",
    "month",
    "quarter",
    "year",
    "day_of_week",
    "month_of_year",
    "quarter_of_year",
  ];
  return typeof value === "string" && allowed.includes(value as DateGranularity)
    ? (value as DateGranularity)
    : null;
}

function asAggregateOp(value: unknown): AggregateOp {
  const allowed: AggregateOp[] = [
    "count",
    "count_empty",
    "count_not_empty",
    "count_unique",
    "sum",
    "avg",
    "min",
    "max",
    "percent_empty",
    "percent_not_empty",
    "count_true",
    "count_false",
    "earliest",
    "latest",
  ];
  return typeof value === "string" && allowed.includes(value as AggregateOp)
    ? (value as AggregateOp)
    : "count";
}

function asAxisNameDisplay(value: unknown): AxisNameDisplay {
  return value === "x" || value === "y" || value === "both" || value === "none"
    ? value
    : "none";
}

function mapChartConfiguration(obj: Record<string, unknown>): ChartConfiguration {
  return {
    configurationType: "graph",
    chartType: asChartType(obj.chartType),
    sourceSchemaId: typeof obj.sourceSchemaId === "string" ? obj.sourceSchemaId : "",
    filterGroup:
      obj.filterGroup && typeof obj.filterGroup === "object"
        ? (obj.filterGroup as DashboardFilterGroup)
        : null,
    primaryAxisField:
      typeof obj.primaryAxisField === "string" ? obj.primaryAxisField : null,
    dateGranularity: asDateGranularity(obj.dateGranularity),
    sortBy: asAxisSort(obj.sortBy, "alphabetical"),
    omitZeroValues: Boolean(obj.omitZeroValues),
    aggregateField: typeof obj.aggregateField === "string" ? obj.aggregateField : null,
    aggregateOp: asAggregateOp(obj.aggregateOp),
    ratioOptionValue:
      typeof obj.ratioOptionValue === "string" ? obj.ratioOptionValue : null,
    secondaryGroupByField:
      typeof obj.secondaryGroupByField === "string" ? obj.secondaryGroupByField : null,
    secondaryDateGranularity: asDateGranularity(obj.secondaryDateGranularity),
    secondarySortBy:
      obj.secondarySortBy == null ? null : asAxisSort(obj.secondarySortBy, "alphabetical"),
    cumulative: Boolean(obj.cumulative),
    rangeMin: typeof obj.rangeMin === "number" ? obj.rangeMin : null,
    rangeMax: typeof obj.rangeMax === "number" ? obj.rangeMax : null,
    color: typeof obj.color === "string" ? obj.color : null,
    axisNameDisplay: asAxisNameDisplay(obj.axisNameDisplay),
    stacked: Boolean(obj.stacked),
    displayDataLabels: Boolean(obj.displayDataLabels),
    displayLegend: obj.displayLegend !== false,
    numberFormat: obj.numberFormat === "full" ? "full" : "short",
    hideEmptyCategory: Boolean(obj.hideEmptyCategory),
    showCenterMetric: Boolean(obj.showCenterMetric),
    prefix: typeof obj.prefix === "string" ? obj.prefix : null,
    suffix: typeof obj.suffix === "string" ? obj.suffix : null,
  };
}

function mapConfiguration(raw: unknown, type: WidgetType): WidgetConfiguration {
  const obj =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};

  if (type === "view") {
    const sortDir = obj.sortDir === "desc" ? "desc" : "asc";
    const limitRaw = typeof obj.limit === "number" ? obj.limit : 25;
    const columns = Array.isArray(obj.columns)
      ? obj.columns.filter((c): c is string => typeof c === "string" && c.trim() !== "")
      : null;
    return {
      configurationType: "view",
      viewId: typeof obj.viewId === "string" ? obj.viewId : "",
      layout: "table",
      columns: columns && columns.length > 0 ? columns : null,
      filterGroup:
        obj.filterGroup && typeof obj.filterGroup === "object"
          ? (obj.filterGroup as DashboardFilterGroup)
          : null,
      sortField: typeof obj.sortField === "string" ? obj.sortField : null,
      sortDir,
      groupByField:
        typeof obj.groupByField === "string" ? obj.groupByField : null,
      limit: Math.min(50, Math.max(1, Math.round(limitRaw))),
    };
  }
  if (type === "iframe") {
    return {
      configurationType: "iframe",
      url: typeof obj.url === "string" ? obj.url : "",
    };
  }
  if (type === "rich_text") {
    return {
      configurationType: "rich_text",
      body: typeof obj.body === "string" ? obj.body : "",
    };
  }

  return mapChartConfiguration(obj);
}

function mapWidget(row: WidgetRow): PageLayoutWidget {
  const type = row.type as WidgetType;
  return {
    id: row.id,
    organizationId: row.organization_id,
    pageLayoutTabId: row.page_layout_tab_id,
    title: row.title,
    type,
    sourceSchemaId: row.source_schema_id,
    gridPosition: mapGridPosition(row.grid_position),
    configuration: mapConfiguration(row.configuration, type),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapTab(row: TabRow, widgets: PageLayoutWidget[]): PageLayoutTab {
  return {
    id: row.id,
    organizationId: row.organization_id,
    pageLayoutId: row.page_layout_id,
    title: row.title,
    position: row.position,
    icon: row.icon,
    layoutMode: "grid",
    widgets,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapLayout(row: LayoutRow, tabs: PageLayoutTab[]): PageLayout {
  return {
    id: row.id,
    organizationId: row.organization_id,
    name: row.name,
    type: "dashboard",
    tabs,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function createEmptyPageLayout(
  client: SupabaseClient,
  orgId: string,
  name: string,
): Promise<{ ok: true; layout: PageLayout } | { ok: false; error: string }> {
  const trimmed = name.trim() || "Dashboard";
  const now = new Date().toISOString();

  const { data: layoutRow, error: layoutError } = await client
    .from("page_layouts")
    .insert({
      organization_id: orgId,
      name: trimmed.slice(0, 200),
      type: "dashboard",
      created_at: now,
      updated_at: now,
    })
    .select("*")
    .single();

  if (layoutError || !layoutRow) {
    return { ok: false, error: layoutError?.message ?? "Failed to create page layout" };
  }

  const { data: tabRow, error: tabError } = await client
    .from("page_layout_tabs")
    .insert({
      organization_id: orgId,
      page_layout_id: layoutRow.id,
      title: "Tab 1",
      position: 0,
      layout_mode: "grid",
      created_at: now,
      updated_at: now,
    })
    .select("*")
    .single();

  if (tabError || !tabRow) {
    await client
      .from("page_layouts")
      .update({ deleted_at: now, updated_at: now })
      .eq("id", layoutRow.id)
      .eq("organization_id", orgId);
    return { ok: false, error: tabError?.message ?? "Failed to create layout tab" };
  }

  return {
    ok: true,
    layout: mapLayout(layoutRow as LayoutRow, [
      mapTab(tabRow as TabRow, []),
    ]),
  };
}

export async function getPageLayoutById(
  client: SupabaseClient,
  orgId: string,
  layoutId: string,
): Promise<{ ok: true; layout: PageLayout } | { ok: false; error: string }> {
  const { data: layoutRow, error: layoutError } = await client
    .from("page_layouts")
    .select("*")
    .eq("id", layoutId)
    .eq("organization_id", orgId)
    .is("deleted_at", null)
    .maybeSingle();

  if (layoutError) {
    return { ok: false, error: layoutError.message };
  }
  if (!layoutRow) {
    return { ok: false, error: "Page layout not found" };
  }

  const { data: tabRows, error: tabError } = await client
    .from("page_layout_tabs")
    .select("*")
    .eq("page_layout_id", layoutId)
    .eq("organization_id", orgId)
    .is("deleted_at", null)
    .order("position", { ascending: true });

  if (tabError) {
    return { ok: false, error: tabError.message };
  }

  const tabs = (tabRows ?? []) as TabRow[];
  const tabIds = tabs.map((tab) => tab.id);

  let widgetsByTab = new Map<string, PageLayoutWidget[]>();
  if (tabIds.length > 0) {
    const { data: widgetRows, error: widgetError } = await client
      .from("page_layout_widgets")
      .select("*")
      .in("page_layout_tab_id", tabIds)
      .eq("organization_id", orgId)
      .is("deleted_at", null);

    if (widgetError) {
      return { ok: false, error: widgetError.message };
    }

    widgetsByTab = new Map();
    for (const row of (widgetRows ?? []) as WidgetRow[]) {
      const list = widgetsByTab.get(row.page_layout_tab_id) ?? [];
      list.push(mapWidget(row));
      widgetsByTab.set(row.page_layout_tab_id, list);
    }
  }

  return {
    ok: true,
    layout: mapLayout(
      layoutRow as LayoutRow,
      tabs.map((tab) => mapTab(tab, widgetsByTab.get(tab.id) ?? [])),
    ),
  };
}

export async function softDeletePageLayout(
  client: SupabaseClient,
  orgId: string,
  layoutId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const now = new Date().toISOString();

  const existing = await getPageLayoutById(client, orgId, layoutId);
  if (!existing.ok) {
    return existing;
  }

  const tabIds = existing.layout.tabs.map((tab) => tab.id);
  const widgetIds = existing.layout.tabs.flatMap((tab) =>
    tab.widgets.map((widget) => widget.id),
  );

  if (widgetIds.length > 0) {
    const { error } = await client
      .from("page_layout_widgets")
      .update({ deleted_at: now, updated_at: now })
      .in("id", widgetIds)
      .eq("organization_id", orgId);
    if (error) {
      return { ok: false, error: error.message };
    }
  }

  if (tabIds.length > 0) {
    const { error } = await client
      .from("page_layout_tabs")
      .update({ deleted_at: now, updated_at: now })
      .in("id", tabIds)
      .eq("organization_id", orgId);
    if (error) {
      return { ok: false, error: error.message };
    }
  }

  const { error } = await client
    .from("page_layouts")
    .update({ deleted_at: now, updated_at: now })
    .eq("id", layoutId)
    .eq("organization_id", orgId);

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function savePageLayoutTree(
  client: SupabaseClient,
  orgId: string,
  layoutId: string,
  payload: SavePageLayoutTreePayload,
): Promise<{ ok: true; layout: PageLayout } | { ok: false; error: string }> {
  const now = new Date().toISOString();
  const trimmedName = payload.name.trim().slice(0, 200);
  if (!trimmedName) {
    return { ok: false, error: "Layout name is required" };
  }

  const current = await getPageLayoutById(client, orgId, layoutId);
  if (!current.ok) {
    return current;
  }

  const { error: layoutUpdateError } = await client
    .from("page_layouts")
    .update({ name: trimmedName, updated_at: now })
    .eq("id", layoutId)
    .eq("organization_id", orgId)
    .is("deleted_at", null);

  if (layoutUpdateError) {
    return { ok: false, error: layoutUpdateError.message };
  }

  const keepTabIds = new Set(
    payload.tabs.map((tab) => tab.id).filter((id): id is string => Boolean(id)),
  );
  const tabsToDelete = current.layout.tabs.filter((tab) => !keepTabIds.has(tab.id));

  for (const tab of tabsToDelete) {
    const widgetIds = tab.widgets.map((widget) => widget.id);
    if (widgetIds.length > 0) {
      const { error } = await client
        .from("page_layout_widgets")
        .update({ deleted_at: now, updated_at: now })
        .in("id", widgetIds)
        .eq("organization_id", orgId);
      if (error) {
        return { ok: false, error: error.message };
      }
    }
    const { error } = await client
      .from("page_layout_tabs")
      .update({ deleted_at: now, updated_at: now })
      .eq("id", tab.id)
      .eq("organization_id", orgId);
    if (error) {
      return { ok: false, error: error.message };
    }
  }

  for (const tabPayload of payload.tabs) {
    let tabId = tabPayload.id;

    if (tabId) {
      const { error } = await client
        .from("page_layout_tabs")
        .update({
          title: tabPayload.title.trim().slice(0, 120) || "Tab",
          position: tabPayload.position,
          icon: tabPayload.icon ?? null,
          updated_at: now,
          deleted_at: null,
        })
        .eq("id", tabId)
        .eq("organization_id", orgId);
      if (error) {
        return { ok: false, error: error.message };
      }
    } else {
      const { data, error } = await client
        .from("page_layout_tabs")
        .insert({
          organization_id: orgId,
          page_layout_id: layoutId,
          title: tabPayload.title.trim().slice(0, 120) || "Tab",
          position: tabPayload.position,
          icon: tabPayload.icon ?? null,
          layout_mode: "grid",
          created_at: now,
          updated_at: now,
        })
        .select("id")
        .single();
      if (error || !data) {
        return { ok: false, error: error?.message ?? "Failed to insert tab" };
      }
      tabId = data.id as string;
    }

    const existingTab = current.layout.tabs.find((tab) => tab.id === tabId);
    const keepWidgetIds = new Set(
      tabPayload.widgets
        .map((widget) => widget.id)
        .filter((id): id is string => Boolean(id)),
    );
    const widgetsToDelete = (existingTab?.widgets ?? []).filter(
      (widget) => !keepWidgetIds.has(widget.id),
    );

    if (widgetsToDelete.length > 0) {
      const { error } = await client
        .from("page_layout_widgets")
        .update({ deleted_at: now, updated_at: now })
        .in(
          "id",
          widgetsToDelete.map((widget) => widget.id),
        )
        .eq("organization_id", orgId);
      if (error) {
        return { ok: false, error: error.message };
      }
    }

    for (const widgetPayload of tabPayload.widgets) {
      const widgetRow = {
        title: widgetPayload.title.trim().slice(0, 200) || "Widget",
        type: widgetPayload.type,
        source_schema_id: widgetPayload.sourceSchemaId ?? null,
        grid_position: widgetPayload.gridPosition,
        configuration: widgetPayload.configuration,
        updated_at: now,
        deleted_at: null,
      };

      if (widgetPayload.id) {
        const { error } = await client
          .from("page_layout_widgets")
          .update({
            ...widgetRow,
            page_layout_tab_id: tabId,
          })
          .eq("id", widgetPayload.id)
          .eq("organization_id", orgId);
        if (error) {
          return { ok: false, error: error.message };
        }
      } else {
        const { error } = await client.from("page_layout_widgets").insert({
          organization_id: orgId,
          page_layout_tab_id: tabId,
          ...widgetRow,
          created_at: now,
        });
        if (error) {
          return { ok: false, error: error.message };
        }
      }
    }
  }

  return getPageLayoutById(client, orgId, layoutId);
}
