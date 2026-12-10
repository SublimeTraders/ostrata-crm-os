export const WORKSPACE_EXPORTS_BUCKET = "workspace-exports" as const;

export const EXPORT_ZIP_RETENTION_MS = 48 * 60 * 60 * 1000;

export const EXPORT_RECORD_PAGE_SIZE = 500;

export const EXPORT_HISTORY_PAGE_SIZE = 10;

export type ExportJobStatus = "pending" | "running" | "succeeded" | "failed";

export type ExportJobTrigger = "manual" | "scheduled";

export type ExportScheduleFrequency = "weekly" | "monthly";

export type ExportObjectSummary = {
  schemaId: string;
  apiName: string;
  label: string;
  recordCount: number;
};

export type ExportJobListItem = {
  id: string;
  trigger: ExportJobTrigger;
  status: ExportJobStatus;
  encoding: string;
  replaceCarriageReturns: boolean;
  includeAllObjects: boolean;
  schemaIds: string[];
  objectSummaries: ExportObjectSummary[];
  totalRecordCount: number;
  storagePath: string | null;
  fileSizeBytes: number | null;
  expiresAt: string | null;
  errorSummary: string | null;
  createdBy: string;
  createdByLabel: string;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
};

export type ExportSchedule = {
  organizationId: string;
  enabled: boolean;
  frequency: ExportScheduleFrequency;
  dayOfWeek: number | null;
  dayOfMonth: number | null;
  preferredHour: number;
  timezone: string;
  startDate: string;
  endDate: string;
  encoding: string;
  replaceCarriageReturns: boolean;
  includeAllObjects: boolean;
  schemaIds: string[];
  nextRunAt: string | null;
  lastRunAt: string | null;
  updatedBy: string;
  updatedAt: string;
};

export type ExportJobConfig = {
  encoding: string;
  replaceCarriageReturns: boolean;
  includeAllObjects: boolean;
  schemaIds: string[];
};
