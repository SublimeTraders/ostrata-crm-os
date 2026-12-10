import { z } from "zod";

import { normalizeIncomingFieldBody } from "@/lib/api/schemas/normalize-field-body";
import { FIELD_TYPES } from "@/lib/workspace/field-types";

export const createObjectBodySchema = z.object({
  name: z.string().min(1).max(120),
  apiName: z.string().min(1).max(80).optional(),
  attachmentsEnabled: z.boolean().optional(),
});

export const updateObjectBodySchema = z
  .object({
    name: z.string().min(1).max(120).optional(),
    apiName: z.string().min(1).max(80).optional(),
  })
  .refine((value) => value.name !== undefined || value.apiName !== undefined, {
    message: "At least one of name or apiName is required.",
  });

const selectOptionBodySchema = z.object({
  label: z.string(),
  apiName: z.string(),
});

const createFieldBodyObjectSchema = z.object({
  name: z.string().min(1).max(120),
  apiName: z.string().min(1).max(80).optional(),
  type: z.enum(FIELD_TYPES),
  required: z.boolean().optional(),
  lookupTargetObjectApiName: z.string().optional(),
  selectOptions: z.array(selectOptionBodySchema).optional(),
  currencyCode: z.string().optional(),
  autoNumberFormat: z.string().optional(),
  autoNumberStart: z.number().int().optional(),
});

export const createFieldBodySchema = z.preprocess(
  normalizeIncomingFieldBody,
  createFieldBodyObjectSchema,
);

export const updateFieldBodySchema = z.preprocess(
  normalizeIncomingFieldBody,
  z
    .object({
      name: z.string().min(1).max(120).optional(),
      apiName: z.string().min(1).max(80).optional(),
      type: z.enum(FIELD_TYPES).optional(),
      selectOptions: z.array(selectOptionBodySchema).optional(),
      currencyCode: z.string().optional(),
    })
    .refine(
      (value) =>
        value.name !== undefined ||
        value.apiName !== undefined ||
        value.type !== undefined ||
        value.selectOptions !== undefined ||
        value.currencyCode !== undefined,
      { message: "At least one field property is required." },
    ),
);

export const createRecordBodySchema = z.object({
  name: z.string().optional(),
  fields: z.record(z.string()).optional(),
});

export const updateRecordBodySchema = z
  .object({
    name: z.string().optional(),
    fields: z.record(z.string()).optional(),
  })
  .refine((value) => value.name !== undefined || value.fields !== undefined, {
    message: "At least one of name or fields is required.",
  });
