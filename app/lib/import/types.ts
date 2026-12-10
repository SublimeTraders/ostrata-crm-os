export const IMPORT_MAX_FILE_BYTES = 10 * 1024 * 1024;
export const IMPORT_MAX_ROWS = 10_000;
/** Draft jobs older than this are auto-removed when import history loads. */
export const IMPORT_STALE_DRAFT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export type ImportSourceType = "spreadsheet" | "external_crm" | "custom";
export type ImportDuplicateMode = "create" | "skip" | "update";
export type ImportJobStatus =
  | "draft"
  | "validated"
  | "pending"
  | "running"
  | "succeeded"
  | "failed"
  | "cancelled";

export type ImportColumnMapping = {
  fileColumn: string;
  fieldApiName: string;
};

export type ImportEmbeddedObjectConfig = {
  enabled: boolean;
  schemaId: string;
  schemaName: string;
  linkFieldApiName: string;
  matchKeyColumn: string;
  mappings: ImportColumnMapping[];
};

export type ImportJobConfig = {
  primaryMappings: ImportColumnMapping[];
  embedded?: ImportEmbeddedObjectConfig;
  warnings: ImportWarning[];
};

export type ImportWarning = {
  code: "auto_number_column" | "events_calendar_disconnected";
  message: string;
  fileColumn?: string;
  fieldApiName?: string;
};

export type ParsedImportFile = {
  fileName: string;
  headers: string[];
  rows: Record<string, string>[];
};

export type ImportValidationError = {
  row: number;
  column?: string;
  message: string;
};

export type ImportValidationResult = {
  ok: boolean;
  errors: ImportValidationError[];
  summary: ImportValidationSummary;
  warnings: ImportWarning[];
};

export type ImportValidationSummary = {
  totalRows: number;
  primaryCreates: number;
  primaryUpdates: number;
  primarySkips: number;
  embeddedCreates: number;
  embeddedUpdates: number;
  embeddedSkips: number;
};

export type ImportResultSummary = {
  primaryCreated: number;
  primaryUpdated: number;
  primarySkipped: number;
  embeddedCreated: number;
  embeddedUpdated: number;
  embeddedSkipped: number;
};

export type ImportSchemaSnapshot = {
  primary: ImportSchemaSnapshotItem;
  embedded?: ImportSchemaSnapshotItem;
};

export type ImportSchemaSnapshotItem = {
  id: string;
  name: string;
  apiName: string;
  fields: Array<{
    apiName: string;
    name: string;
    type: string;
    required: boolean;
  }>;
};

export const IMPORT_WIZARD_STEPS = [
  { id: "upload", title: "Upload file", shortTitle: "Upload", helpSectionId: "setup-import-upload" },
  { id: "source", title: "Source type", shortTitle: "Source", helpSectionId: "setup-import" },
  { id: "object", title: "Primary object", shortTitle: "Object", helpSectionId: "setup-import" },
  { id: "mapping", title: "Column mapping", shortTitle: "Mapping", helpSectionId: "setup-import-mapping" },
  { id: "embedded", title: "Related object", shortTitle: "Related", helpSectionId: "setup-import-related" },
  { id: "duplicates", title: "Duplicate handling", shortTitle: "Duplicates", helpSectionId: "setup-import-duplicates" },
  { id: "review", title: "Review & validate", shortTitle: "Validate", helpSectionId: "setup-import-validate" },
  { id: "running", title: "Import", shortTitle: "Import", helpSectionId: "setup-import-history" },
] as const;

export type ImportWizardStepId = (typeof IMPORT_WIZARD_STEPS)[number]["id"];

/** Statuses that block deletion (job may still be executing). */
export const IMPORT_JOB_NON_DELETABLE_STATUSES = new Set<ImportJobStatus>([
  "running",
  "pending",
]);

export function canDeleteImportJob(status: ImportJobStatus): boolean {
  return !IMPORT_JOB_NON_DELETABLE_STATUSES.has(status);
}

/** Incomplete sessions removed when the same admin starts a new upload. */
export const IMPORT_JOB_ABANDONED_STATUSES = new Set<ImportJobStatus>(["draft", "validated"]);

export function isAbandonedImportJob(status: ImportJobStatus): boolean {
  return IMPORT_JOB_ABANDONED_STATUSES.has(status);
}
