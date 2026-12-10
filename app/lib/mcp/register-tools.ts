import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import {
  mcpCreateRecord,
  mcpDeleteRecord,
  mcpDescribeObject,
  mcpGetRecord,
  mcpListObjects,
  mcpListRelatedRecords,
  mcpSearchRecords,
  mcpUpdateRecord,
} from "@/lib/mcp/executors/records";
import {
  mcpAddField,
  mcpCreateObject,
  mcpDeleteObject,
  mcpRemoveField,
  mcpUpdateField,
  mcpUpdateObject,
} from "@/lib/mcp/executors/schema-mutations";
import {
  mcpCreateImportJob,
  mcpGetImportJob,
  mcpListImportJobs,
  mcpRunImportJob,
  mcpValidateImportJob,
} from "@/lib/mcp/executors/import";
import {
  mcpDeleteAttachment,
  mcpListAttachments,
  mcpUploadAttachment,
} from "@/lib/mcp/executors/attachments";
import {
  mcpCreateNote,
  mcpDeleteNote,
  mcpListNotes,
  mcpQueryNotes,
} from "@/lib/mcp/executors/notes";
import { mcpDraftEmailToContact, mcpSendEmail } from "@/lib/mcp/executors/email";
import { runMcpToolWithAudit } from "@/lib/mcp/with-mcp-audit";
import { executeCountRecords } from "@/lib/ai/tool-registry/executors/count-records";
import { filterVisibleSchemas } from "@/lib/api/api-permissions";
import { getMcpExecutorContext } from "@/lib/mcp/context";
import { mcpErrorResult, mcpTextResult } from "@/lib/mcp/helpers";
import { listCustomObjectSchemasEnsuringDefaults } from "@/lib/workspace/custom-object-schemas";
import { FIELD_TYPES } from "@/lib/workspace/field-types";

const mcpSelectOptionSchema = z.object({
  apiName: z.string(),
  label: z.string().optional(),
  name: z.string().optional(),
});

const fieldFilterSchema = z.object({
  field: z.string(),
  operator: z
    .enum(["eq", "gt", "gte", "lt", "lte", "is_empty", "is_not_empty"])
    .optional(),
  value: z.string().optional(),
  values: z.array(z.string()).optional(),
});

const searchFiltersSchema = z
  .object({
    created_date_range: z
      .enum(["today", "yesterday", "this_week", "last_week", "this_month", "last_month"])
      .optional(),
    updated_date_range: z
      .enum(["today", "yesterday", "this_week", "last_week", "this_month", "last_month"])
      .optional(),
    text_search: z.string().max(80).optional(),
    field_filters: z.array(fieldFilterSchema).optional(),
    has_related: z
      .object({
        child_object: z.string(),
        exists: z.boolean().optional(),
      })
      .optional(),
    has_attachments: z.boolean().optional(),
  })
  .optional();

export function registerOstrataMcpTools(server: McpServer) {
  server.registerTool(
    "list_objects",
    {
      title: "List objects",
      description: "List CRM object types visible to this connection, with readable fields.",
      inputSchema: {},
    },
    async () => runMcpToolWithAudit("list_objects", {}, () => mcpListObjects()),
  );

  server.registerTool(
    "describe_object",
    {
      title: "Describe object",
      description: "Get one object schema by apiName (e.g. contacts, deals).",
      inputSchema: {
        objectApiName: z.string().describe("Object API name"),
      },
    },
    async ({ objectApiName }) =>
      runMcpToolWithAudit("describe_object", { objectApiName }, ({ objectApiName: apiName }) =>
        mcpDescribeObject(apiName),
      ),
  );

  server.registerTool(
    "search_records",
    {
      title: "Search records",
      description:
        "Search records with structured filters. Use query for quick name/text search. Paginate with offset + limit (max 50 per page). Omit object_name or use 'all' for cross-schema search. For exact totals use count_records instead — search is display-capped.",
      inputSchema: {
        object_name: z.string().optional(),
        object_names: z.array(z.string()).optional(),
        query: z
          .string()
          .max(80)
          .optional()
          .describe("Shorthand text search (same as filters.text_search)."),
        filters: searchFiltersSchema,
        limit: z.number().int().min(1).max(50).optional(),
        offset: z
          .number()
          .int()
          .min(0)
          .max(10_000)
          .optional()
          .describe("Skip this many matching records (for pagination)."),
      },
    },
    async (input) => runMcpToolWithAudit("search_records", input, mcpSearchRecords),
  );

  server.registerTool(
    "count_records",
    {
      title: "Count records",
      description:
        "Exact SQL COUNT(*) for one object. Pass object_name (apiName or display name). Use for how-many / totals — never use search_records for exact counts.",
      inputSchema: {
        object_name: z
          .string()
          .describe("Object apiName or display name (e.g. contacts, Contacts)."),
      },
    },
    async (input) =>
      runMcpToolWithAudit("count_records", input, async () => {
        const ctx = getMcpExecutorContext();
        const { data: schemas, error } = await listCustomObjectSchemasEnsuringDefaults(
          ctx.supabase,
          ctx.orgId,
        );
        if (error) {
          return mcpErrorResult(error);
        }
        const visible = filterVisibleSchemas(schemas, ctx.capabilities);
        const result = await executeCountRecords(
          {
            organizationId: ctx.orgId,
            userId: ctx.userId,
            schemas: visible,
            locale: "en",
            mode: "chat",
            canCreate: false,
            canUpdate: false,
            canDelete: false,
          },
          input,
          ctx.supabase,
        );
        if (!result.ok) {
          return mcpErrorResult(result.error ?? "Count failed");
        }
        return mcpTextResult(result.result);
      }),
  );

  server.registerTool(
    "get_record",
    {
      title: "Get record",
      description: "Get one record by object API name and record id.",
      inputSchema: {
        objectApiName: z.string(),
        recordId: z.string().uuid(),
      },
    },
    async ({ objectApiName, recordId }) =>
      runMcpToolWithAudit("get_record", { objectApiName, recordId }, ({ objectApiName, recordId }) =>
        mcpGetRecord(objectApiName, recordId),
      ),
  );

  server.registerTool(
    "create_record",
    {
      title: "Create record",
      description: "Create a record. Fields use field apiNames from describe_object.",
      inputSchema: {
        objectApiName: z.string(),
        name: z.string().optional(),
        fields: z.record(z.string()).optional(),
      },
    },
    async ({ objectApiName, name, fields }) =>
      runMcpToolWithAudit("create_record", { objectApiName, name, fields }, (input) =>
        mcpCreateRecord(input.objectApiName, { name: input.name, fields: input.fields }),
      ),
  );

  server.registerTool(
    "update_record",
    {
      title: "Update record",
      description: "Update record fields.",
      inputSchema: {
        objectApiName: z.string(),
        recordId: z.string().uuid(),
        name: z.string().optional(),
        fields: z.record(z.string()).optional(),
      },
    },
    async ({ objectApiName, recordId, name, fields }) =>
      runMcpToolWithAudit(
        "update_record",
        { objectApiName, recordId, name, fields },
        (input) =>
          mcpUpdateRecord(input.objectApiName, input.recordId, {
            name: input.name,
            fields: input.fields,
          }),
      ),
  );

  server.registerTool(
    "delete_record",
    {
      title: "Delete record",
      description: "Delete one record.",
      inputSchema: {
        objectApiName: z.string(),
        recordId: z.string().uuid(),
      },
    },
    async ({ objectApiName, recordId }) =>
      runMcpToolWithAudit("delete_record", { objectApiName, recordId }, ({ objectApiName, recordId }) =>
        mcpDeleteRecord(objectApiName, recordId),
      ),
  );

  server.registerTool(
    "list_related_records",
    {
      title: "List related records",
      description: "List child records linked to a parent via lookup fields.",
      inputSchema: {
        objectApiName: z.string().describe("Parent object API name"),
        recordId: z.string().uuid(),
        childObjectApiName: z.string().optional(),
        limit: z.number().int().min(1).max(50).optional(),
      },
    },
    async (input) => runMcpToolWithAudit("list_related_records", input, mcpListRelatedRecords),
  );

  server.registerTool(
    "create_object",
    {
      title: "Create object",
      description: "Create a custom CRM object.",
      inputSchema: {
        name: z.string(),
        apiName: z.string(),
        attachmentsEnabled: z.boolean().optional(),
      },
    },
    async (body) => runMcpToolWithAudit("create_object", body, mcpCreateObject),
  );

  server.registerTool(
    "update_object",
    {
      title: "Update object",
      description: "Update object name, apiName, or attachments setting.",
      inputSchema: {
        objectApiName: z.string(),
        name: z.string().optional(),
        apiName: z.string().optional(),
        attachmentsEnabled: z.boolean().optional(),
      },
    },
    async ({ objectApiName, ...body }) =>
      runMcpToolWithAudit("update_object", { objectApiName, ...body }, ({ objectApiName, ...rest }) =>
        mcpUpdateObject(objectApiName, rest),
      ),
  );

  server.registerTool(
    "delete_object",
    {
      title: "Delete object",
      description: "Delete a custom object (not default CRM objects).",
      inputSchema: { objectApiName: z.string() },
    },
    async ({ objectApiName }) =>
      runMcpToolWithAudit("delete_object", { objectApiName }, ({ objectApiName: apiName }) =>
        mcpDeleteObject(apiName),
      ),
  );

  server.registerTool(
    "add_field",
    {
      title: "Add field",
      description:
        "Add a field to an object. For lookup pass lookup.targetObjectApiName (or lookupTargetObjectApiName). For select pass options: [{ label, apiName }] — name is accepted as a label alias. REST aliases selectOptions also work. Creating a select without options is rejected.",
      inputSchema: {
        objectApiName: z.string(),
        name: z.string(),
        apiName: z.string(),
        type: z.enum(FIELD_TYPES),
        required: z.boolean().optional(),
        options: z.array(mcpSelectOptionSchema).optional(),
        selectOptions: z.array(mcpSelectOptionSchema).optional(),
        lookup: z
          .object({
            targetObjectApiName: z.string(),
          })
          .optional(),
        lookupTargetObjectApiName: z.string().optional(),
        currencyCode: z.string().optional(),
        autoNumberFormat: z.string().optional(),
        autoNumberStart: z.number().int().optional(),
      },
    },
    async ({ objectApiName, ...field }) =>
      runMcpToolWithAudit("add_field", { objectApiName, ...field }, ({ objectApiName, ...rest }) =>
        mcpAddField(objectApiName, rest),
      ),
  );

  server.registerTool(
    "update_field",
    {
      title: "Update field",
      description:
        "Update a field on an object. For picklists pass options or selectOptions: [{ label, apiName }].",
      inputSchema: {
        objectApiName: z.string(),
        fieldApiName: z.string(),
        name: z.string().optional(),
        apiName: z.string().optional(),
        type: z.enum(FIELD_TYPES).optional(),
        required: z.boolean().optional(),
        options: z.array(mcpSelectOptionSchema).optional(),
        selectOptions: z.array(mcpSelectOptionSchema).optional(),
        currencyCode: z.string().optional(),
      },
    },
    async ({ objectApiName, fieldApiName, ...field }) =>
      runMcpToolWithAudit(
        "update_field",
        { objectApiName, fieldApiName, ...field },
        ({ objectApiName, fieldApiName, ...rest }) => mcpUpdateField(objectApiName, fieldApiName, rest),
      ),
  );

  server.registerTool(
    "remove_field",
    {
      title: "Remove field",
      description: "Remove a field from an object.",
      inputSchema: {
        objectApiName: z.string(),
        fieldApiName: z.string(),
      },
    },
    async ({ objectApiName, fieldApiName }) =>
      runMcpToolWithAudit(
        "remove_field",
        { objectApiName, fieldApiName },
        ({ objectApiName, fieldApiName }) => mcpRemoveField(objectApiName, fieldApiName),
      ),
  );

  server.registerTool(
    "list_import_jobs",
    {
      title: "List import jobs",
      description: "List bulk import jobs (requires workspace admin profile).",
      inputSchema: {},
    },
    async () => runMcpToolWithAudit("list_import_jobs", {}, () => mcpListImportJobs()),
  );

  server.registerTool(
    "create_import_job",
    {
      title: "Create import job",
      description: "Create a bulk import job draft.",
      inputSchema: {
        job: z.record(z.unknown()),
      },
    },
    async ({ job }) => runMcpToolWithAudit("create_import_job", { job }, ({ job: payload }) => mcpCreateImportJob(payload)),
  );

  server.registerTool(
    "get_import_job",
    {
      title: "Get import job",
      description: "Get import job status and configuration.",
      inputSchema: { jobId: z.string().uuid() },
    },
    async ({ jobId }) =>
      runMcpToolWithAudit("get_import_job", { jobId }, ({ jobId: id }) => mcpGetImportJob(id)),
  );

  server.registerTool(
    "validate_import_job",
    {
      title: "Validate import job",
      description: "Validate an import job before running.",
      inputSchema: { jobId: z.string().uuid() },
    },
    async ({ jobId }) =>
      runMcpToolWithAudit("validate_import_job", { jobId }, ({ jobId: id }) => mcpValidateImportJob(id)),
  );

  server.registerTool(
    "run_import_job",
    {
      title: "Run import job",
      description: "Execute a validated import job.",
      inputSchema: { jobId: z.string().uuid() },
    },
    async ({ jobId }) =>
      runMcpToolWithAudit("run_import_job", { jobId }, ({ jobId: id }) => mcpRunImportJob(id)),
  );

  server.registerTool(
    "list_attachments",
    {
      title: "List attachments",
      description: "List file attachments on a record.",
      inputSchema: {
        objectApiName: z.string(),
        recordId: z.string().uuid(),
      },
    },
    async ({ objectApiName, recordId }) =>
      runMcpToolWithAudit(
        "list_attachments",
        { objectApiName, recordId },
        ({ objectApiName, recordId }) => mcpListAttachments(objectApiName, recordId),
      ),
  );

  server.registerTool(
    "upload_attachment",
    {
      title: "Upload attachment",
      description: "Upload a file to a record (base64-encoded content, max 10MB).",
      inputSchema: {
        objectApiName: z.string(),
        recordId: z.string().uuid(),
        fileName: z.string(),
        mimeType: z.string().optional(),
        contentBase64: z.string(),
      },
    },
    async (input) => runMcpToolWithAudit("upload_attachment", input, mcpUploadAttachment),
  );

  server.registerTool(
    "delete_attachment",
    {
      title: "Delete attachment",
      description: "Delete a record attachment by id.",
      inputSchema: { attachmentId: z.string().uuid() },
    },
    async ({ attachmentId }) =>
      runMcpToolWithAudit("delete_attachment", { attachmentId }, ({ attachmentId: id }) =>
        mcpDeleteAttachment(id),
      ),
  );

  server.registerTool(
    "list_notes",
    {
      title: "List notes",
      description: "List notes on one CRM record, newest first.",
      inputSchema: {
        objectApiName: z.string(),
        recordId: z.string().uuid(),
      },
    },
    async ({ objectApiName, recordId }) =>
      runMcpToolWithAudit(
        "list_notes",
        { objectApiName, recordId },
        ({ objectApiName, recordId }) => mcpListNotes(objectApiName, recordId),
      ),
  );

  server.registerTool(
    "query_notes",
    {
      title: "Query notes",
      description:
        "Search note text, or list all notes on a record when query is omitted and recordId is set.",
      inputSchema: {
        query: z.string().max(80).optional(),
        objectApiName: z.string().optional(),
        recordId: z.string().uuid().optional(),
        limit: z.number().int().min(1).max(50).optional(),
      },
    },
    async (input) => runMcpToolWithAudit("query_notes", input, mcpQueryNotes),
  );

  server.registerTool(
    "create_note",
    {
      title: "Create note",
      description:
        "Add a note to a record. source=system marks notetaker/integration notes (shown as System).",
      inputSchema: {
        objectApiName: z.string(),
        recordId: z.string().uuid(),
        body: z.string().min(1).max(32768),
        source: z.enum(["user", "system", "mcp", "api"]).optional(),
      },
    },
    async (input) => runMcpToolWithAudit("create_note", input, mcpCreateNote),
  );

  server.registerTool(
    "delete_note",
    {
      title: "Delete note",
      description: "Delete a note by id. Requires record update on the parent object.",
      inputSchema: {
        noteId: z.string().uuid(),
        objectApiName: z.string().optional(),
      },
    },
    async (input) => runMcpToolWithAudit("delete_note", input, mcpDeleteNote),
  );

  server.registerTool(
    "draft_email_to_contact",
    {
      title: "Draft email to contact",
      description:
        "Generate an AI email draft to a CRM contact using CRM context and the connection owner's Gmail history.",
      inputSchema: {
        contactId: z.string().uuid(),
        instructions: z.string().optional(),
        locale: z.enum(["en", "fr"]).optional(),
      },
    },
    async (input) => runMcpToolWithAudit("draft_email_to_contact", input, mcpDraftEmailToContact),
  );

  server.registerTool(
    "send_email",
    {
      title: "Send email",
      description:
        "Send a plain-text email from the MCP connection owner's connected Gmail account.",
      inputSchema: {
        toEmail: z.string().email(),
        subject: z.string().min(1).max(500),
        body: z.string().min(1),
        ccEmails: z.array(z.string().email()).optional(),
      },
    },
    async (input) => runMcpToolWithAudit("send_email", input, mcpSendEmail),
  );
}
