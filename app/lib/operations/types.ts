export type PilotMessageRole = "user" | "assistant" | "system";

export type PilotToolCall = {
  name: string;
  status: "pending" | "done";
};

export type PilotRecordLookupMeta = {
  targetSchemaId: string;
  cardinality: "one" | "many";
};

export type PilotRecordListField = {
  apiName: string;
  name: string;
  type: string;
  required?: boolean;
  selectOptions?: { label: string; apiName: string }[];
  currencyCode?: string;
  currencyDecimals?: number;
  lookup?: PilotRecordLookupMeta;
  /** `system` for seeded fields; user id for workspace-created fields. */
  createdBy?: string;
};

export type PilotRecordSystemField = {
  label: string;
  value: string;
};

export type PilotRecordCard = {
  id: string;
  name: string;
  customData: Record<string, string>;
  updatedAt: string | null;
  metaLine?: string;
  badge?: string;
  relativeTime?: string;
  /** Read-only metadata for the “System” subsection (created / modified by and dates). */
  systemFields?: PilotRecordSystemField[];
  createdAt?: string | null;
  createdByLabel?: string;
  updatedByLabel?: string;
};

/** Record row in a list — always carries object type for combined search results. */
export type PilotRecordListEntry = PilotRecordCard & {
  schemaId: string;
  schemaName: string;
};

export type PilotCalendarListEvent = {
  id: string;
  summary: string;
  start: string;
  end: string;
  htmlLink: string | null;
};

export type PilotCalendarListMeta = {
  type: "calendar_list";
  events: PilotCalendarListEvent[];
  timeMin?: string;
  timeMax?: string;
};

export type PilotGmailListMessage = {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  to: string;
  date: string;
  snippet: string;
};

export type PilotGmailListMeta = {
  type: "gmail_list";
  messages: PilotGmailListMessage[];
  /**
   * Relative inbox window when no explicit Gmail `query` was used.
   * Omitted for query/person-driven historical searches (do not default to "today").
   */
  timeRange?: "today" | "yesterday" | "tomorrow" | "this_week" | "next_week" | "this_month";
  query?: string;
};

export type PilotDriveListFile = {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime: string | null;
  webViewLink: string | null;
  excerpt: string | null;
  isFolder?: boolean;
};

export type PilotDriveListMeta = {
  type: "drive_list";
  query?: string;
  folderId?: string;
  folderName?: string;
  files: PilotDriveListFile[];
};

export type PilotRecordListMeta = {
  type: "record_list";
  /** Empty when {@link multiSchema} is true. */
  schemaId: string;
  schemaName: string;
  multiSchema: boolean;
  totalCount: number;
  hasMore: boolean;
  /** True when the scan hit the row cap — more matches may exist beyond the window. */
  truncated?: boolean;
  /** Default field layout (single-type lists). */
  fields: PilotRecordListField[];
  /** Per-type fields when {@link multiSchema} is true. */
  fieldsBySchemaId?: Record<string, PilotRecordListField[]>;
  records: PilotRecordListEntry[];
  /** When set, the list opens this record expanded (e.g. user chose Open from a related list). */
  focusRecordId?: string | null;
  /** True when this list accumulates records created this turn (cascade / sequential creates). */
  createdAccumulated?: boolean;
};

export type SchemaRecordPermissions = {
  canView: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
};

export type SchemaFieldPermissionFlags = {
  canRead: boolean;
  canEdit: boolean;
};

export type PilotRecordPermissions = {
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  bySchemaId: Record<string, SchemaRecordPermissions>;
  fieldsBySchemaId: Record<string, Record<string, SchemaFieldPermissionFlags>>;
};

export type PilotRecordCreatedMeta = {
  type: "record_created";
  schemaId: string;
  schemaName: string;
  recordId: string;
  recordName: string;
  fields: PilotRecordListField[];
  records: PilotRecordCard[];
  /** User confirmed required fields on the create-review card. */
  reviewFinalized?: boolean;
  /** User cancelled the create-review card; record was discarded. */
  reviewDiscarded?: boolean;
};

export type PilotCompanyCreateFlowMatch = {
  siren: string;
  name: string;
  address: string | null;
};

export type PilotCompanyCreateFlowMeta = {
  type: "company_create_flow";
  step: "mode_choice" | "registry_pick";
  requestId: string;
  sourceUserMessageId: string;
  parsed: {
    companyName: string;
    fields: Record<string, string>;
  };
  registryEnabled: boolean;
  selectedMode?: "standard" | "enriched";
  registryMatches?: PilotCompanyCreateFlowMatch[];
};

export type PilotDateRangePreset =
  | "today"
  | "yesterday"
  | "this_week"
  | "last_week"
  | "this_month"
  | "last_month";

export type PilotStructuredFieldFilter = {
  field: string;
  value?: string;
  values?: string[];
  operator?: string;
};

export type PilotHasRelatedFilter = {
  child_object: string;
  exists?: boolean;
};

/** Serializable search filters for reports/dashboards (matches AI tool shape). */
export type PilotSearchFiltersSpec = {
  created_date_range?: PilotDateRangePreset;
  updated_date_range?: PilotDateRangePreset;
  text_search?: string;
  field_filters?: PilotStructuredFieldFilter[];
  has_related?: PilotHasRelatedFilter;
};

export type PilotReportMeasure = "count" | "sum";

export type PilotReportGroupBy = {
  field: string;
  measure: PilotReportMeasure;
  sumField?: string;
};

export type ReportQuerySpec = {
  schemaId: string;
  schemaName: string;
  filters?: PilotSearchFiltersSpec;
  columnApiNames: string[];
  groupBy?: PilotReportGroupBy;
  title?: string;
};

export type PilotReportColumn = {
  apiName: string;
  label: string;
  type: string;
};

export type PilotReportRow = {
  id: string;
  cells: Record<string, string>;
};

export type PilotReportMeta = {
  type: "report";
  title: string;
  filterSummary?: string;
  query: ReportQuerySpec;
  columns: PilotReportColumn[];
  rows: PilotReportRow[];
  totalCount: number;
  hasMore: boolean;
  summary?: { label: string; value: string }[];
  isGrouped?: boolean;
};

export type DashboardWidgetType = "bar" | "line" | "metric" | "table" | "pie";

export type DashboardWidgetSpec = {
  id: string;
  type: DashboardWidgetType;
  title: string;
  groupBy?: string;
  measure?: PilotReportMeasure;
  sumField?: string;
  columnApiNames?: string[];
  limit?: number;
};

export type DashboardObjectQuery = {
  schemaId: string;
  schemaName: string;
  filters?: PilotSearchFiltersSpec;
};

/** @deprecated Single-object widget spec; AI-designed dashboards use {@link PilotDashboardDesign}. */
export type DashboardQuerySpec = {
  schemaId: string;
  schemaName: string;
  filters?: PilotSearchFiltersSpec;
  widgets: DashboardWidgetSpec[];
  title?: string;
};

export type DashboardMultiQuerySpec = {
  title?: string;
  objects: DashboardObjectQuery[];
};

export type PilotDashboardDataSet = {
  key: string;
  objectName: string;
  kind: "series" | "table" | "metric";
  series?: ChartDataPoint[];
  seriesLabel?: string;
  tableColumns?: PilotReportColumn[];
  tableRows?: PilotReportRow[];
  metricValue?: string;
  metricLabel?: string;
};

export type PilotDashboardDesignWidget = {
  id: string;
  kind: "metric" | "bar" | "line" | "pie" | "table" | "heading";
  title: string;
  dataKey: string;
  span?: 1 | 2;
  footnote?: string;
};

export type PilotDashboardDesignSection = {
  id: string;
  title: string;
  widgets: PilotDashboardDesignWidget[];
};

export type PilotDashboardDesign = {
  title: string;
  subtitle?: string;
  /** Widget grid within each section. */
  layout: "single" | "double";
  /** How object sections are arranged: stack (default) or columns (side by side). */
  sectionLayout?: "stack" | "columns";
  styleNotes?: string;
  sections: PilotDashboardDesignSection[];
};

export type FilterControlSpec =
  | {
      kind: "date_range";
      field: "created" | "updated";
      label: string;
      value?: PilotDateRangePreset;
    }
  | {
      kind: "picklist";
      field: string;
      label: string;
      options: { label: string; apiName: string }[];
      value?: string;
    };

export type ChartDataPoint = {
  name: string;
  value: number;
};

export type DashboardWidgetResult = {
  id: string;
  type: DashboardWidgetType;
  title: string;
  series?: ChartDataPoint[];
  metricValue?: string;
  metricLabel?: string;
  tableColumns?: PilotReportColumn[];
  tableRows?: PilotReportRow[];
};

export type PilotDashboardMeta = {
  type: "dashboard";
  title: string;
  /** AI-composed layout bound to {@link datasets} keys. */
  design?: PilotDashboardDesign;
  datasets?: Record<string, PilotDashboardDataSet>;
  query?: DashboardMultiQuerySpec;
  /** @deprecated Single-object refresh path */
  legacyQuery?: DashboardQuerySpec;
  filterSummary?: string;
  totalRecords: number;
  hasMore: boolean;
  /** Legacy single-object dashboards (older threads). */
  filterControls?: FilterControlSpec[];
  widgets?: DashboardWidgetResult[];
};

export type PilotLiveViewLinkMeta = {
  type: "live_view_link";
  viewId: string;
  title: string;
  url: string;
  mcpUri?: string;
};

export type PilotEmailComposeCcContact = {
  contactId: string;
  name: string;
  email: string;
};

export type PilotEmailComposeFromAccount = {
  connectionId: string;
  email: string;
  isPrimary: boolean;
};

export type PilotEmailComposeMeta = {
  type: "email_compose";
  status: "draft" | "sent" | "cancelled";
  contactId: string;
  contactName: string;
  toEmail: string;
  cc: PilotEmailComposeCcContact[];
  subject: string;
  body: string;
  instructions?: string;
  fromEmail?: string | null;
  /** Selected Gmail Composio connection to send from. */
  fromConnectionId?: string | null;
  /** Connected Gmail accounts available for the From picker. */
  fromAccounts?: PilotEmailComposeFromAccount[];
  gmailConnected: boolean;
  gmailHistoryCount?: number;
  sourceRecord?: { schemaId: string; recordId: string; schemaName: string };
};

/** Approval-gated overdue follow-up batch queued by prepare_followup_batch. */
export type PilotFollowupBatchMeta = {
  type: "followup_batch";
  batchId: string;
  draftIds: string[];
  count: number;
  status: "review" | "sending" | "done";
};

export type PilotAiFieldsRefreshedMeta = {
  type: "ai_fields_refreshed";
  schemaId: string;
  schemaName: string;
  recordId: string;
  recordName: string;
  fieldApiNames: string[];
  success: boolean;
};

export type PilotAskQuestionsMeta = {
  type: "ask_questions";
  questions: Array<{
    header: string;
    question: string;
    options: Array<{
      label: string;
      description?: string;
      isRecommended?: boolean;
    }>;
  }>;
  /** True when any option was chosen (legacy whole-form flag). */
  answered?: boolean;
  /** Per-question answered option labels (index → label). */
  answeredByQuestion?: Record<number, string>;
};

/**
 * AI credit wallet is empty — copy and the Top up CTA are decided by the
 * VIEWER's role at render time (threads are shared; roles change). No
 * `canTopUp` flag is persisted on purpose.
 */
export type PilotCreditsExhaustedMeta = {
  type: "credits_exhausted";
};

/** Appended after a successful in-chat top-up. Copy is chosen from the viewer locale. */
export type PilotCreditsToppedUpMeta = {
  type: "credits_topped_up";
};

export type PilotMessageMeta =
  | PilotRecordCreatedMeta
  | PilotCompanyCreateFlowMeta
  | PilotRecordListMeta
  | PilotCalendarListMeta
  | PilotGmailListMeta
  | PilotDriveListMeta
  | PilotReportMeta
  | PilotDashboardMeta
  | PilotLiveViewLinkMeta
  | PilotEmailComposeMeta
  | PilotFollowupBatchMeta
  | PilotAiFieldsRefreshedMeta
  | PilotAskQuestionsMeta
  | PilotCreditsExhaustedMeta
  | PilotCreditsToppedUpMeta
  | {
      type: "error";
    };

export type PilotMessage = {
  id: string;
  role: PilotMessageRole;
  content: string;
  createdAt: number;
  toolCalls?: PilotToolCall[];
  meta?: PilotMessageMeta;
  /** Set on user messages so shared threads show who sent each prompt. */
  authorUserId?: string;
  authorFirstName?: string;
};

export type SlashCommand = {
  id: string;
  name: string;
  label: string;
  description: string;
  usage: string;
  example: string;
};

export type PilotCreateDraft = {
  schemaId: string;
  schemaName: string;
  values: Record<string, string>;
};

export type PilotThreadShareMember = {
  userId: string;
  displayName: string;
};

/** Everyone who can appear as a prompt author in this thread. */
export type PilotThreadParticipant = {
  userId: string;
  displayName: string;
  firstName: string;
  avatarUrl?: string | null;
};

export type PilotChatThread = {
  id: string;
  title: string;
  messages: PilotMessage[];
  createdAt: number;
  updatedAt: number;
  /** When true, the first user message will not overwrite the title. */
  titleManuallySet?: boolean;
  /** In-progress /create — values retained until required fields are satisfied. */
  createDraft?: PilotCreateDraft | null;
  ownerUserId?: string;
  ownerDisplayName?: string;
  isOwner?: boolean;
  sharedWith?: PilotThreadShareMember[];
  sharedWithCount?: number;
  participants?: PilotThreadParticipant[];
};

export type PilotThreadListMode = "personal" | "shared";

export type PilotThreadsSnapshot = {
  threads: PilotChatThread[];
  activeThreadId: string | null;
};
