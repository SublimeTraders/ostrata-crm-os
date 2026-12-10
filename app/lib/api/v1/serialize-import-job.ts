import type { ImportJobListItem } from "@/lib/import/import-jobs";
import type {
  ImportColumnMapping,
  ImportValidationResult,
  ImportWarning,
} from "@/lib/import/types";

export type ApiImportEmbeddedConfig = {
  enabled: true;
  objectApiName: string;
  linkFieldApiName: string;
  matchKeyColumn: string;
  mappings: ImportColumnMapping[];
};

export type ApiImportJobConfig = {
  primaryMappings: ImportColumnMapping[];
  embedded: ApiImportEmbeddedConfig | null;
  warnings: ImportWarning[];
};

export type ApiImportJob = {
  id: string;
  fileName: string;
  status: ImportJobListItem["status"];
  rowCount: number;
  sourceType: ImportJobListItem["sourceType"];
  duplicateMode: ImportJobListItem["duplicateMode"];
  primaryObject: {
    apiName: string | null;
    name: string | null;
  };
  result: ImportJobListItem["resultSummary"];
  errorSummary: string | null;
  createdAt: string;
  finishedAt: string | null;
};

export type ApiImportJobDetail = ApiImportJob & {
  config: ApiImportJobConfig;
  validation: ImportValidationResult | null;
};

export function serializeImportJobListItem(job: ImportJobListItem): ApiImportJob {
  return {
    id: job.id,
    fileName: job.fileName,
    status: job.status,
    rowCount: job.rowCount,
    sourceType: job.sourceType,
    duplicateMode: job.duplicateMode,
    primaryObject: {
      apiName: job.primarySchemaApiName,
      name: job.primarySchemaName,
    },
    result: job.resultSummary,
    errorSummary: job.errorSummary,
    createdAt: job.createdAt,
    finishedAt: job.finishedAt,
  };
}

export function serializeImportJobDetail(input: {
  job: ImportJobListItem;
  config: ApiImportJobConfig;
  validation: ImportValidationResult | null;
}): ApiImportJobDetail {
  return {
    ...serializeImportJobListItem(input.job),
    config: input.config,
    validation: input.validation,
  };
}
