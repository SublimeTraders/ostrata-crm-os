import type { PilotMessage } from "@/lib/operations/types";
import type { PilotAiModelId } from "@/lib/ai/pilot-models";

export type LiveViewComplexityTier = "simple" | "standard" | "interactive";

export type LiveViewModelMode = "auto" | "fixed";

export type LiveViewContext = {
  schemaIds: string[];
  schemaNames: string[];
  filters?: Record<string, unknown>;
  modelId?: PilotAiModelId | string;
  complexityTier?: LiveViewComplexityTier;
  seedRecordCount?: number;
};

export type LiveViewRecord = {
  id: string;
  organizationId: string;
  ownerUserId: string;
  title: string;
  description: string;
  prompt: string;
  html: string;
  htmlVersion: number;
  context: LiveViewContext;
  sourceThreadId: string | null;
  createdAt: string;
  updatedAt: string;
  isOwner: boolean;
  ownerDisplayName?: string;
  sharedWithCount?: number;
  previewStoragePath?: string | null;
};

export type LiveViewListItem = {
  id: string;
  title: string;
  description: string;
  previewUrl: string | null;
  htmlVersion: number;
  updatedAt: string;
  isOwner: boolean;
  isPinned: boolean;
  ownerDisplayName: string;
  sharedWithCount: number;
};

/** Server-formatted list row — dates rendered on server to avoid hydration mismatches. */
export type LiveViewListItemDisplay = LiveViewListItem & {
  editedAtLabel: string;
};

export type LiveViewShareMember = {
  userId: string;
  displayName: string;
  email?: string | null;
};

export type LiveViewProfileShare = {
  permissionProfileId: string;
  profileName: string;
  memberCount?: number;
};

export type LiveViewShareProfileCandidate = {
  id: string;
  name: string;
  description: string | null;
  memberCount: number;
};

export type LiveViewThread = {
  id: string;
  viewId: string;
  messages: PilotMessage[];
  updatedAt: string;
};

export type LiveViewSeedRecord = {
  id: string;
  name: string;
  schemaId: string;
  schemaName: string;
  customData: Record<string, string>;
  createdAt: string | null;
  updatedAt: string | null;
};

export type LiveViewDatasetSeriesPoint = {
  name: string;
  value: number;
};

export type LiveViewDatasetTableColumn = {
  apiName: string;
  label: string;
};

export type LiveViewDatasetTableRow = {
  id: string;
  cells: Record<string, string>;
};

/** Pre-aggregated analytics passed to the iframe at runtime. */
export type LiveViewDataset = {
  key: string;
  objectName: string;
  kind: "metric" | "series" | "table";
  metricValue?: string;
  metricLabel?: string;
  series?: LiveViewDatasetSeriesPoint[];
  seriesLabel?: string;
  tableColumns?: LiveViewDatasetTableColumn[];
  tableRows?: LiveViewDatasetTableRow[];
};

export type LiveViewReverseLookup = {
  childSchemaId: string;
  childSchemaName: string;
  childSchemaApiName: string;
  fieldApiName: string;
  fieldLabel: string;
};

export type LiveViewSchemaField = {
  apiName: string;
  name: string;
  type: string;
  required?: boolean;
  selectOptions?: { label: string; apiName: string }[];
  lookupTargetSchemaId?: string;
  lookupTarget?: string;
  displayKey?: string;
};

export type LiveViewSchemaBundle = {
  schemaId: string;
  schemaName: string;
  apiName: string;
  fields: LiveViewSchemaField[];
  /** Lookup fields on other objects that point at this schema (child → parent). */
  reverseLookups?: LiveViewReverseLookup[];
};

export type LiveViewSchemaPermissions = {
  canView: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
};

export type LiveViewRuntimeSeed = {
  schemas: LiveViewSchemaBundle[];
  records: LiveViewSeedRecord[];
  datasets: Record<string, LiveViewDataset>;
  /** Per-schema CRUD flags for the signed-in viewer (fail-closed when missing). */
  permissions?: Record<string, LiveViewSchemaPermissions>;
  /** UI locale for runtime chrome (sidebar labels, toasts). */
  uiLocale?: "en" | "fr";
};

/** MCP-compatible tool result shape for interactive UI hosts. */
export type LiveViewMcpResource = {
  uri: string;
  url: string;
  title: string;
  viewId: string;
};
