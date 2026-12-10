export type AiFieldBatchJobStatus =
  | "pending"
  | "running"
  | "succeeded"
  | "failed"
  | "cancelled";

export type AiFieldBatchMode = "missing" | "all";

export type AiFieldBatchJobSource = "import" | "scope";

export type AiFieldBatchQueueItem = {
  schemaId: string;
  schemaName: string;
  recordId: string;
  recordName: string;
};

export type AiFieldBatchJobConfig = {
  source: AiFieldBatchJobSource;
  schemaIds: string[];
  includeEmbedded?: boolean;
  schemaId?: string;
  schemaName?: string;
  createdFrom?: string;
  createdTo?: string;
};

export type AiFieldBatchJobListItem = {
  id: string;
  status: AiFieldBatchJobStatus;
  mode: AiFieldBatchMode;
  importJobId: string | null;
  importFileName: string | null;
  schemaName: string | null;
  scopeLabel: string | null;
  totalCount: number;
  processedCount: number;
  succeededCount: number;
  failedCount: number;
  errorSummary: string | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
};

export type AiFieldBatchJobDetail = AiFieldBatchJobListItem & {
  cursor: number;
};

export const AI_FIELD_BATCH_MAX_RECORDS = 500;

export function aiFieldBatchProgressPercent(
  job: Pick<AiFieldBatchJobListItem, "totalCount" | "processedCount">,
): number {
  if (job.totalCount <= 0) {
    return 0;
  }
  return Math.min(100, Math.round((job.processedCount / job.totalCount) * 100));
}

export function isAiFieldBatchJobActive(status: AiFieldBatchJobStatus): boolean {
  return status === "pending" || status === "running";
}

export function canCancelAiFieldBatchJob(status: AiFieldBatchJobStatus): boolean {
  return status === "pending" || status === "running";
}

export function formatAiFieldBatchScopeLabel(config: AiFieldBatchJobConfig): string | null {
  if (config.source === "scope" && config.schemaName) {
    if (config.createdFrom && config.createdTo) {
      return `${config.schemaName} · ${config.createdFrom.slice(0, 10)}–${config.createdTo.slice(0, 10)}`;
    }
    return config.schemaName;
  }
  return null;
}
