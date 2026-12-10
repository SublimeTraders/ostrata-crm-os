import type { FieldFilter } from "@/lib/operations/pilot-record-filters";

export const STANDARD_VIEWS_OPS_MAX = 15;
export const STANDARD_VIEWS_OPS_INLINE = 5;

/** Max rows scanned for Standard View list/kanban (filter + page + count). */
export const STANDARD_VIEW_FETCH_CAP = 500;

export const STANDARD_VIEW_PAGE_SIZES = [25, 50, 100] as const;
export type StandardViewPageSize = (typeof STANDARD_VIEW_PAGE_SIZES)[number];

export type StandardViewType = "list" | "kanban";

/** Stored filter row in standard_views.filters / user prefs (maps to FieldFilter). */
export type StandardViewStoredFilter = {
  fieldApiName: string;
  matchValues?: string[];
  numericOp?: FieldFilter["numericOp"];
  numericValue?: number;
  dateOp?: FieldFilter["dateOp"];
  dateValue?: string;
  empty?: FieldFilter["empty"];
  userPhrase?: string;
};

export type StandardViewCategory = {
  id: string;
  organizationId: string;
  name: string;
  sortOrder: number;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
};

/** Per-user sidebar category (personal). */
export type StandardViewUserCategory = {
  id: string;
  organizationId: string;
  userId: string;
  name: string;
  sortOrder: number;
  labelColor: string;
  createdAt: string;
  updatedAt: string;
};

export type StandardViewObjectSetting = {
  id: string;
  organizationId: string;
  schemaId: string;
  categoryId: string | null;
  icon: string;
  color: string;
  sortOrder: number;
  visible: boolean;
};

/** Per-user sidebar list row (personal title/icon/color/placement). */
export type StandardViewUserSidebarItem = {
  id: string;
  organizationId: string;
  userId: string;
  viewId: string;
  categoryId: string | null;
  title: string;
  icon: string;
  color: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

export type StandardViewRecord = {
  id: string;
  organizationId: string;
  schemaId: string;
  title: string;
  viewType: StandardViewType;
  allowedTypes: StandardViewType[];
  kanbanFieldApiName: string | null;
  columns: string[];
  filters: StandardViewStoredFilter[];
  searchFields: string[];
  isSeeded: boolean;
  showInOperations: boolean;
  operationsSortOrder: number | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
};

export type StandardViewUserPreferences = {
  id: string;
  userId: string;
  viewId: string;
  columns: string[] | null;
  filters: StandardViewStoredFilter[] | null;
  preferredViewType: StandardViewType | null;
};

export type EffectiveStandardViewLayout = {
  columns: string[];
  filters: StandardViewStoredFilter[];
  viewType: StandardViewType;
  searchFields: string[];
  kanbanFieldApiName: string | null;
  allowedTypes: StandardViewType[];
};

export type StandardViewSidebarItem = {
  setting: StandardViewObjectSetting;
  schemaName: string;
  schemaApiName: string;
  view: StandardViewRecord | null;
};

export type StandardViewOpsShortcut = {
  viewId: string;
  schemaId: string;
  title: string;
  icon: string;
  color: string;
  schemaApiName: string;
};

/** Curated Lucide icon keys for object sidebar. */
export const STANDARD_VIEW_ICON_OPTIONS = [
  "building-2",
  "users",
  "handshake",
  "list-todo",
  "file-text",
  "user-plus",
  "shopping-cart",
  "box",
  "briefcase",
  "calendar",
  "package",
  "clipboard-list",
  "mail",
  "star",
  "tag",
  "target",
  "phone",
  "map-pin",
  "globe",
  "credit-card",
  "receipt",
  "truck",
  "warehouse",
  "factory",
  "megaphone",
  "heart",
  "bookmark",
  "flag",
  "zap",
  "layers",
  "layout-dashboard",
  "folder",
  "percent",
  "chart-column",
  "clock",
  "check-circle-2",
  "sparkles",
  "lightbulb",
  "rocket",
  "shield",
  "key",
  "link-2",
  "message-square",
  "send",
  "inbox",
  "archive",
  "settings",
  "wrench",
  "activity",
  "home",
  "store",
  "gift",
  "award",
] as const;

export const STANDARD_VIEW_COLOR_OPTIONS = [
  "#64748b",
  "#0f766e",
  "#1d4ed8",
  "#7c3aed",
  "#be123c",
  "#c2410c",
  "#a16207",
  "#15803d",
] as const;

/** Soft label backgrounds for personal categories. */
export const STANDARD_VIEW_CATEGORY_LABEL_COLORS = [
  "#64748b",
  "#0f766e",
  "#1d4ed8",
  "#7c3aed",
  "#be123c",
  "#c2410c",
  "#a16207",
  "#15803d",
  "#0369a1",
  "#4d7c0f",
] as const;
