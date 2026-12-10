export {
  BAR_MAX_BARS,
  CHART_SCAN_CAP,
  EMPTY_CATEGORY_KEY,
  EMPTY_CATEGORY_LABEL,
  LINE_MAX_POINTS,
  MAX_DASHBOARD_TABS,
  MAX_WIDGETS_PER_TAB,
  PIE_MAX_SLICES,
  SECONDARY_MAX_GROUPS,
} from "@/lib/dashboards/constants";

export const DASHBOARDS_OBJECT_API_NAME = "dashboards";
export const PAGE_LAYOUT_ID_FIELD = "page_layout_id";

export type WidgetType = "graph" | "view" | "iframe" | "rich_text";

export type ChartType = "bar" | "line" | "pie" | "gauge" | "aggregate";

/** 12-column grid placement for a widget. */
export type GridPosition = {
  column: number;
  columnSpan: number;
  row: number;
  rowSpan: number;
};

export type DateGranularity =
  | "day"
  | "week"
  | "month"
  | "quarter"
  | "year"
  | "day_of_week"
  | "month_of_year"
  | "quarter_of_year";

export type AggregateOp =
  | "count"
  | "count_empty"
  | "count_not_empty"
  | "count_unique"
  | "sum"
  | "avg"
  | "min"
  | "max"
  | "percent_empty"
  | "percent_not_empty"
  | "count_true"
  | "count_false"
  | "earliest"
  | "latest";

export type AxisSort =
  | "position"
  | "alphabetical"
  | "value_asc"
  | "value_desc"
  | "manual";

export type AxisNameDisplay = "none" | "x" | "y" | "both";

export type FilterOperand =
  | "contains"
  | "does_not_contain"
  | "is"
  | "is_not"
  | "is_empty"
  | "is_not_empty"
  | "gte"
  | "lte"
  | "is_relative"
  | "is_in_past"
  | "is_in_future"
  | "is_today"
  | "is_before"
  | "is_after";

export type RelativeDateValue =
  | "PAST_7_DAY"
  | "PAST_30_DAY"
  | "THIS_1_WEEK"
  | "THIS_1_MONTH"
  | "THIS_1_QUARTER"
  | "THIS_1_YEAR"
  | "NEXT_7_DAY"
  | "NEXT_30_DAY";

export type DashboardFilterRule = {
  id: string;
  fieldApiName: string;
  operand: FilterOperand;
  value?: string;
  values?: string[];
};

export type DashboardFilterGroup = {
  id: string;
  logic: "and" | "or";
  rules: DashboardFilterRule[];
};

export type ChartConfiguration = {
  configurationType: "graph";
  chartType: ChartType;
  sourceSchemaId: string;
  filterGroup?: DashboardFilterGroup | null;
  primaryAxisField?: string | null;
  dateGranularity?: DateGranularity | null;
  sortBy?: AxisSort;
  omitZeroValues?: boolean;
  aggregateField?: string | null;
  aggregateOp: AggregateOp;
  ratioOptionValue?: string | null;
  secondaryGroupByField?: string | null;
  secondaryDateGranularity?: DateGranularity | null;
  secondarySortBy?: AxisSort | null;
  cumulative?: boolean;
  rangeMin?: number | null;
  rangeMax?: number | null;
  color?: string | null;
  axisNameDisplay?: AxisNameDisplay;
  stacked?: boolean;
  displayDataLabels?: boolean;
  displayLegend?: boolean;
  numberFormat: "short" | "full";
  hideEmptyCategory?: boolean;
  showCenterMetric?: boolean;
  prefix?: string | null;
  suffix?: string | null;
};

export type ViewWidgetLayout = "table";

export type ViewConfiguration = {
  configurationType: "view";
  viewId: string;
  /** Display layout — table only for now. */
  layout?: ViewWidgetLayout;
  /**
   * Column apiNames to show (order = display order).
   * Null/undefined/empty → use the Standard View’s columns.
   */
  columns?: string[] | null;
  filterGroup?: DashboardFilterGroup | null;
  sortField?: string | null;
  sortDir?: "asc" | "desc";
  groupByField?: string | null;
  /** Max rows to show (1–50). Defaults to 25. */
  limit?: number;
};

export type IframeConfiguration = {
  configurationType: "iframe";
  url: string;
};

export type RichTextConfiguration = {
  configurationType: "rich_text";
  body: string;
};

export type WidgetConfiguration =
  | ChartConfiguration
  | ViewConfiguration
  | IframeConfiguration
  | RichTextConfiguration;

export type PageLayoutWidget = {
  id: string;
  organizationId: string;
  pageLayoutTabId: string;
  title: string;
  type: WidgetType;
  sourceSchemaId: string | null;
  gridPosition: GridPosition;
  configuration: WidgetConfiguration;
  createdAt: string;
  updatedAt: string;
};

export type PageLayoutTab = {
  id: string;
  organizationId: string;
  pageLayoutId: string;
  title: string;
  position: number;
  icon: string | null;
  layoutMode: "grid";
  widgets: PageLayoutWidget[];
  createdAt: string;
  updatedAt: string;
};

export type PageLayout = {
  id: string;
  organizationId: string;
  name: string;
  type: "dashboard";
  tabs: PageLayoutTab[];
  createdAt: string;
  updatedAt: string;
};

export type ChartSeriesPoint = {
  name: string;
  value: number;
  key?: string;
};

export type ChartSeriesGroup = {
  key: string;
  label: string;
  points: ChartSeriesPoint[];
};

export type ChartWidgetData = {
  chartType: ChartType;
  series: ChartSeriesPoint[];
  seriesGroups?: ChartSeriesGroup[];
  metricValue?: number;
  metricLabel?: string;
  /** Display name for the X-axis field (category). */
  axisXLabel?: string;
  /** Display name for the Y-axis measure (aggregation). */
  axisYLabel?: string;
  indexBy?: string;
  hasTooManyGroups?: boolean;
};
