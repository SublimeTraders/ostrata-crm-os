import { z } from "zod";

import { IMPORT_MAX_ROWS } from "@/lib/import/types";

export const importColumnMappingSchema = z.object({
  fileColumn: z.string().min(1).max(200),
  fieldApiName: z.string().min(1).max(80),
});

export const importEmbeddedConfigSchema = z.object({
  enabled: z.literal(true),
  objectApiName: z.string().min(1).max(80),
  linkFieldApiName: z.string().min(1).max(80),
  matchKeyColumn: z.string().min(1).max(200),
  mappings: z.array(importColumnMappingSchema),
});

export const createImportJobBodySchema = z.object({
  fileName: z.string().min(1).max(255),
  headers: z.array(z.string().min(1).max(200)).min(1),
  rows: z.array(z.record(z.string())).min(1).max(IMPORT_MAX_ROWS),
  primaryObjectApiName: z.string().min(1).max(80),
  sourceType: z.enum(["spreadsheet", "external_crm", "custom"]).optional(),
  duplicateMode: z.enum(["create", "skip", "update"]).optional(),
  primaryMappings: z.array(importColumnMappingSchema).optional(),
  embedded: importEmbeddedConfigSchema.optional().nullable(),
});

export const updateImportJobBodySchema = z
  .object({
    sourceType: z.enum(["spreadsheet", "external_crm", "custom"]).optional(),
    primaryObjectApiName: z.string().min(1).max(80).optional(),
    duplicateMode: z.enum(["create", "skip", "update"]).optional(),
    primaryMappings: z.array(importColumnMappingSchema).optional(),
    embedded: importEmbeddedConfigSchema.nullable().optional(),
  })
  .refine(
    (value) =>
      value.sourceType !== undefined ||
      value.primaryObjectApiName !== undefined ||
      value.duplicateMode !== undefined ||
      value.primaryMappings !== undefined ||
      value.embedded !== undefined,
    { message: "At least one property is required." },
  );
