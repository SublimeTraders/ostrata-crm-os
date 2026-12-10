import { z } from "zod";

import { executeCreateLiveViewTool } from "@/lib/ai/execute-pilot-live-view";
import {
  formatRegistryIntegrationDisabledMessage,
  pilotGlobalCreateDenied,
  pilotGlobalDeleteDenied,
  pilotGlobalUpdateDenied,
} from "@/lib/ai/pilot-ui-messages";
import {
  executePrepareFollowupBatch,
  prepareFollowupBatchInputSchema,
} from "@/lib/ai/tool-registry/executors/prepare-followup-batch";
import type { ToolExecuteResult, ToolIndexEntry, ToolRegistryContext } from "@/lib/ai/tool-registry/types";
import {
  buildPilotDriveListMeta,
  buildPilotGmailListMeta,
  executeCreateGoogleCalendarEventTool,
  executeDeleteGoogleCalendarEventsTool,
  executeGetContactEmailHistoryTool,
  executeGetGmailMessageTool,
  executeListGmailMessagesTool,
  executeListGoogleCalendarEventsTool,
  executeReadGoogleDriveFileTool,
  executeSearchGoogleDriveTool,
  executeSendGmailMessageTool,
  executeUpdateGoogleCalendarEventsTool,
  formatDriveListUserMessage,
  formatGmailListUserMessage,
  PILOT_GOOGLE_TOOL_NAMES,
  resolveDriveToolQuery,
} from "@/lib/integrations/google/pilot/server";
import {
  executeApproveRegistryChangesTool,
  executeDismissRegistryChangesTool,
  executeEnrichCompanyTool,
  executeImportRegistryContactsTool,
  executeListRegistryDirigeantsTool,
  executeQueryBodaccEventsTool,
  executeSearchRegistryCompaniesTool,
  PILOT_REGISTRY_TOOL_NAMES,
} from "@/lib/integrations/registry/pilot/server";
import { createLiveViewInputSchema } from "@/lib/live-views/schemas";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

/** Same window options `execute-tools.ts` (google) resolves relative dates from. */
const calendarTimeRangeSchema = z.enum([
  "today",
  "tomorrow",
  "this_week",
  "next_week",
  "this_month",
]);

const gmailTimeRangeSchema = z.enum([
  "today",
  "yesterday",
  "tomorrow",
  "this_week",
  "next_week",
  "this_month",
]);

const listCalendarEventsSchema = z.object({
  time_range: calendarTimeRangeSchema.optional().describe("Relative window; default today if no explicit dates."),
  start_date: z.string().optional().describe("Inclusive start YYYY-MM-DD when not using time_range."),
  end_date: z.string().optional().describe("Inclusive end YYYY-MM-DD for a custom range."),
  text_query: z.string().optional().describe("Optional free-text filter passed to Google Calendar."),
  max_results: z.number().int().min(1).max(50).optional(),
});

const createCalendarEventSchema = z.object({
  title: z.string().describe("Event title / subject"),
  start_datetime: z.string().describe("Start as ISO 8601 datetime, e.g. 2026-06-05T14:00:00"),
  end_datetime: z.string().describe("End as ISO 8601 datetime, e.g. 2026-06-05T15:00:00"),
  description: z.string().optional().describe("Optional event description"),
  location: z.string().optional().describe("Optional location"),
  attendee_emails: z.array(z.string()).optional().describe("Optional invitee email addresses"),
  add_google_meet: z.boolean().optional().describe("When true, add a Google Meet video link"),
});

const deleteCalendarEventsSchema = z.object({
  time_range: calendarTimeRangeSchema.optional().describe("Relative window; default today if no explicit dates."),
  start_date: z.string().optional().describe("Inclusive start YYYY-MM-DD when not using time_range."),
  end_date: z.string().optional().describe("Inclusive end YYYY-MM-DD for a custom range."),
  event_ids: z
    .array(z.string())
    .optional()
    .describe("Optional subset of Google Calendar event ids from a prior list; omit to clear all events in the window."),
  text_query: z.string().optional().describe("Optional free-text filter passed to Google Calendar."),
  max_results: z.number().int().min(1).max(50).optional(),
});

const updateCalendarEventsSchema = z.object({
  time_range: calendarTimeRangeSchema.optional().describe("Source window containing meetings to move."),
  start_date: z.string().optional().describe("Inclusive source start YYYY-MM-DD."),
  end_date: z.string().optional().describe("Inclusive source end YYYY-MM-DD."),
  offset_minutes: z
    .number()
    .int()
    .optional()
    .describe("Shift each meeting by this many minutes (positive = later, negative = earlier)."),
  target_date: z
    .string()
    .optional()
    .describe("Move meetings to this calendar date YYYY-MM-DD from TODAY anchors, keeping each meeting's time of day."),
  target_date_phrase: z
    .string()
    .optional()
    .describe("Relative target day if ISO unknown: monday, next friday, etc. Server resolves in user timezone."),
  target_start_wall: z
    .string()
    .optional()
    .describe("Exact target start in user wall time YYYY-MM-DDTHH:mm:ss (from TODAY anchors), e.g. monday 10am."),
  event_ids: z.array(z.string()).optional().describe("Optional subset of Google Calendar event ids from a prior list."),
  text_query: z.string().optional(),
  max_results: z.number().int().min(1).max(50).optional(),
});

const listGmailMessagesSchema = z.object({
  time_range: gmailTimeRangeSchema
    .optional()
    .describe(
      'Relative inbox window ONLY when query and person_name are omitted — e.g. "today", "yesterday", "this_week". NEVER pass time_range together with query; query wins and time_range is ignored.',
    ),
  person_name: z
    .string()
    .optional()
    .describe(
      "Person to find in From/To/Cc/Bcc (contact history — sent AND received). Prefer get_contact_email_history for full thread bodies. Omitting time_range is required; it is ignored if set.",
    ),
  query: z
    .string()
    .optional()
    .describe(
      "Full Gmail search string (native operators supported: after:, before:, from:, to:, in:sent, in:anywhere, newer_than:, etc.). When set, time_range is ignored — do not pass time_range. For contact exchanges use (from:EMAIL OR to:EMAIL OR cc:EMAIL OR bcc:EMAIL) in:anywhere so sent AND received are included unless the user restricts to in:sent/in:inbox.",
    ),
  max_results: z.number().int().min(1).max(25).optional(),
});

const getGmailMessageSchema = z.object({
  message_id: z.string().describe("Gmail message id"),
});

const getContactEmailHistorySchema = z.object({
  contact_id: z.string().uuid().optional().describe("CRM Contacts record id when known"),
  email: z.string().optional().describe("Contact email when known"),
  person_name: z.string().optional().describe("Contact display name to resolve from CRM Contacts"),
  max_threads: z
    .number()
    .int()
    .min(1)
    .max(10)
    .optional()
    .describe("Max recent threads to return with full bodies (default 5)"),
});

const sendGmailMessageSchema = z.object({
  to: z.string().describe("Recipient email address"),
  subject: z.string().describe("Email subject line"),
  body: z.string().describe("Plain-text email body"),
  thread_id: z.string().optional().describe("Gmail thread id when replying in a thread"),
  in_reply_to_message_id: z.string().optional().describe("Gmail message id being replied to"),
});

const searchGoogleDriveSchema = z.object({
  query: z
    .string()
    .optional()
    .describe("Short keywords for Drive search (name or content), inferred from the user's intent. Omit when listing a folder by folder_id or browsing recent files."),
  folder_id: z
    .string()
    .optional()
    .describe("Drive folder id (from a prior search where is_folder is true). Lists files and subfolders inside that folder."),
  max_results: z.number().int().min(1).max(20).optional(),
});

const readGoogleDriveFileSchema = z.object({
  file_id: z.string().describe("Drive file id from search_google_drive or retrieved context"),
});

const enrichCompanySchema = z.object({
  record_name: z.string().optional().describe("Company display name in CRM"),
  record_id: z.string().optional().describe("Company record id when known"),
  siren: z.string().optional().describe("9-digit SIREN to apply directly"),
  name: z.string().optional().describe("Registry legal name when SIREN unknown"),
  address: z.string().optional().describe("Optional address hint for disambiguation"),
});

const searchRegistryCompaniesSchema = z.object({
  query: z.string().describe("Company name, SIREN, or SIRET"),
  max_results: z.number().int().min(1).max(20).optional(),
});

const listRegistryDirigeantsSchema = z.object({
  record_name: z.string().optional(),
  record_id: z.string().optional(),
  siren: z.string().optional(),
});

const importRegistryContactsSchema = z.object({
  record_name: z.string().optional(),
  record_id: z.string().optional(),
  dirigeant_keys: z.array(z.string()).min(1).describe("Keys from list_registry_dirigeants (e.g. d0, d1)"),
});

const queryBodaccEventsSchema = z.object({
  record_name: z.string().optional(),
  record_id: z.string().optional(),
});

const approveRegistryChangesSchema = z.object({
  record_name: z.string().optional(),
  record_id: z.string().optional(),
  event_ids: z.array(z.string()).optional().describe("Pending BODACC event ids"),
  field_api_names: z.array(z.string()).optional().describe("Specific pending enrichment fields to apply"),
});

const dismissRegistryChangesSchema = z.object({
  record_name: z.string().optional(),
  record_id: z.string().optional(),
  event_ids: z.array(z.string()).optional(),
});

function findSchema(
  schemas: CustomObjectSchemaListItem[] | undefined,
  name: string,
): CustomObjectSchemaListItem | undefined {
  return schemas?.find((schema) => schema.name === name);
}

function ok(result: unknown, extra?: Partial<ToolExecuteResult>): ToolExecuteResult {
  return { ok: true, result, ...extra };
}

function fail(error: string | undefined, extra?: Partial<ToolExecuteResult>): ToolExecuteResult {
  const message = error ?? "Unknown error";
  return { ok: false, result: { error: message }, error: message, ...extra };
}

function parse<T>(schema: z.ZodType<T>, args: unknown): { data: T } | { failResult: ToolExecuteResult } {
  const parsed = schema.safeParse(args ?? {});
  if (!parsed.success) {
    return {
      failResult: {
        ok: false,
        result: { error: "Invalid arguments", issues: parsed.error.issues },
        error: "Invalid arguments",
      },
    };
  }
  return { data: parsed.data };
}

/** Missing org/user context — same wording used by createPilotAiTools. */
function contextUnavailable(label: string): ToolExecuteResult {
  return fail(`${label} context is unavailable for this turn.`);
}

function registryContextUnavailable(): ToolExecuteResult {
  return fail("Registry context is unavailable for this turn.");
}

function registryDisabledResponse(ctx: ToolRegistryContext): ToolExecuteResult {
  const message = formatRegistryIntegrationDisabledMessage(ctx.locale);
  return fail(message, { result: { error: message, registry_disabled: true } });
}

function buildLiveViewEntry(): ToolIndexEntry {
  return {
    name: "create_live_view",
    category: "live_view",
    description:
      "Create a saved live view (HTML mini-app at /dashboard/views): kanban, dashboard, chart board, or explicit list/table **view**. Do NOT use for ordinary filtered chat lists (contacts without X, deals expiring this month) — use search_records instead unless the user asked for a view/dashboard/kanban/vue.",
    displayLabel: "Create live view",
    isWrite: true,
    inputSchema: createLiveViewInputSchema,
    execute: async (ctx, args) => {
      if (!ctx.organizationId || !ctx.userId) {
        return contextUnavailable("Live view");
      }
      const parsed = parse(createLiveViewInputSchema, args);
      if ("failResult" in parsed) return parsed.failResult;

      const result = await executeCreateLiveViewTool(ctx.schemas, parsed.data, {
        userMessage: ctx.userMessage ?? "",
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        pilotModel: ctx.pilotModel ?? null,
        liveViewModel: ctx.liveViewModel ?? null,
        liveViewModelMode: ctx.liveViewModelMode ?? null,
        sourceThreadId: ctx.sourceThreadId ?? null,
        locale: ctx.locale,
      });

      if (!result.ok) {
        return fail(result.error);
      }

      return ok(
        {
          view_id: result.viewId,
          title: result.meta.title,
          url: result.meta.url,
          message: result.message,
        },
        { meta: result.meta, userMessage: result.message },
      );
    },
  };
}

const openEmailComposeSchema = z.object({
  contact_id: z
    .string()
    .optional()
    .describe("CRM contact record id when already known (e.g. from a prior search_records call)."),
  contact_name: z
    .string()
    .optional()
    .describe("Contact name to resolve when the id is unknown."),
  subject: z.string().optional().describe("Optional email subject."),
  instructions: z
    .string()
    .optional()
    .describe("What the email should say — used to draft the body in the user's language."),
});

function buildPrepareFollowupBatchEntry(): ToolIndexEntry {
  return {
    name: "prepare_followup_batch",
    category: "action",
    description:
      "Queue personalized overdue follow-up email drafts for user approval (review card). Does NOT send mail. Call once after ALL overdue pages are collected and Gmail history is classified (active unanswered vs historical-only). Never claim email was sent.",
    displayLabel: "Prepare follow-up batch",
    isWrite: true,
    inputSchema: prepareFollowupBatchInputSchema,
    execute: executePrepareFollowupBatch,
  };
}

function buildEmailComposeEntry(): ToolIndexEntry {
  return {
    name: "open_email_compose",
    category: "action",
    description:
      "Open the email compose panel so the user can review and send an email to a CRM contact. Use whenever the user asks to write, draft, or send an email. Pass contact_id when known, otherwise contact_name.",
    displayLabel: "Open email compose",
    isWrite: false,
    inputSchema: openEmailComposeSchema,
    execute: async (ctx, args) => {
      if (!ctx.organizationId || !ctx.userId) return contextUnavailable("Email");
      const parsed = parse(openEmailComposeSchema, args);
      if ("failResult" in parsed) return parsed.failResult;
      const input = parsed.data;

      const { openEmailComposePanelAction, startEmailComposeAction } = await import(
        "@/app/[locale]/dashboard/operations/email-compose-actions"
      );

      let contactId = input.contact_id?.trim() || undefined;
      if (!contactId && input.contact_name?.trim()) {
        const { searchRecordsAcrossSchemas } = await import(
          "@/lib/operations/pilot-cross-schema-search"
        );
        const { CONTACTS_OBJECT_NAME } = await import("@/lib/workspace/contacts-schema");
        const contactsSchema = ctx.schemas.find((s) => s.name === CONTACTS_OBJECT_NAME);
        if (contactsSchema) {
          const search = await searchRecordsAcrossSchemas({
            schemas: [contactsSchema],
            structured: { text_search: input.contact_name.trim() },
          });
          if (search.ok && search.meta.records.length === 1) {
            contactId = search.meta.records[0]!.id;
          }
        }
      }

      const compose = contactId
        ? await startEmailComposeAction({
            contactId,
            instructions: input.instructions?.trim() || undefined,
            subject: input.subject?.trim() || undefined,
            generateDraft: false,
          })
        : await openEmailComposePanelAction({
            contactNameHint: input.contact_name?.trim() || undefined,
            instructions: input.instructions?.trim() || undefined,
            subject: input.subject?.trim() || undefined,
          });

      if (!compose.ok) return fail(compose.error);

      return ok(
        { opened: true, contact_id: contactId ?? null },
        { meta: compose.meta },
      );
    },
  };
}

const startCompanyCreateSchema = z.object({
  company_name: z.string().describe("Name of the company to create."),
  fields: z
    .record(z.string(), z.string())
    .optional()
    .describe("Optional additional field values keyed by field apiName (e.g. website, city)."),
  mode: z
    .enum(["ask", "standard", "enriched"])
    .optional()
    .describe(
      "ask (default) shows the user a choice card between standard and registry-enriched creation when the registry is enabled. Use standard/enriched directly only when the user already stated their preference.",
    ),
});

function buildStartCompanyCreateEntry(): ToolIndexEntry {
  return {
    name: "start_company_create",
    category: "action",
    description:
      "Create a company (Companies object). Always use this instead of create_record for companies: when the French company registry is enabled it lets the user pick between standard creation and registry-enriched creation (SIREN, address, dirigeants). Returns a UI card the user interacts with.",
    displayLabel: "Create company",
    isWrite: true,
    inputSchema: startCompanyCreateSchema,
    execute: async (ctx, args) => {
      if (!ctx.organizationId || !ctx.userId) return contextUnavailable("Company create");
      if (!ctx.canCreate) return fail(pilotGlobalCreateDenied(ctx.locale));
      const parsedArgs = parse(startCompanyCreateSchema, args);
      if ("failResult" in parsedArgs) return parsedArgs.failResult;
      const input = parsedArgs.data;

      const {
        buildCompanyCreateModeChoiceResult,
        continueCompanyCreateFlow,
        resolveCompaniesSchema,
      } = await import("@/lib/integrations/registry/pilot/company-create-flow");
      const { getWorkspaceRegistrySettings } = await import(
        "@/lib/integrations/registry/workspace-settings"
      );
      const { randomUUID } = await import("node:crypto");

      const companySchema = resolveCompaniesSchema(ctx.schemas, ctx.locale);
      if (!companySchema) {
        return fail("Companies object is not available in this workspace.");
      }

      const companyName = input.company_name.trim();
      if (!companyName) return fail("company_name is required.");
      const fields: Record<string, string> = { ...(input.fields ?? {}) };
      if (!fields.name?.trim()) fields.name = companyName;
      const parsed = {
        companyName,
        fields,
        userMessage: ctx.userMessage ?? companyName,
      };

      const registrySettings = await getWorkspaceRegistrySettings(ctx.organizationId);
      const lastUser = [...(ctx.thread?.messages ?? [])]
        .reverse()
        .find((m) => m.role === "user");
      const requestedMode = input.mode ?? "ask";

      // Registry off, or user already chose → run the flow step directly.
      if (!registrySettings.enabled || requestedMode !== "ask") {
        const result = await continueCompanyCreateFlow({
          meta: {
            type: "company_create_flow",
            step: "mode_choice",
            requestId: randomUUID(),
            sourceUserMessageId: lastUser?.id ?? randomUUID(),
            parsed: { companyName: parsed.companyName, fields: parsed.fields },
            registryEnabled: registrySettings.enabled,
          },
          continue: {
            action: "select_mode",
            mode:
              registrySettings.enabled && requestedMode === "enriched"
                ? "enriched"
                : "standard",
          },
          parsed,
          locale: ctx.locale,
          organizationId: ctx.organizationId,
          userId: ctx.userId,
          companySchema,
        });
        if (result.meta?.type === "record_created") {
          return ok(
            {
              company_name: companyName,
              mode: requestedMode,
              record_id: result.meta.recordId,
            },
            { meta: result.meta, userMessage: result.content },
          );
        }
        // Mode card / registry pick / failed create — no row inserted.
        return ok(
          {
            company_name: companyName,
            mode: requestedMode,
            pending_proposal: true,
            awaiting_user_choice: result.meta?.type === "company_create_flow",
          },
          { meta: result.meta, userMessage: result.content },
        );
      }

      const choice = buildCompanyCreateModeChoiceResult({
        parsed,
        sourceUserMessageId: lastUser?.id ?? randomUUID(),
        registryEnabled: true,
        locale: ctx.locale,
      });
      return ok(
        {
          company_name: companyName,
          mode: "ask",
          awaiting_user_choice: true,
          pending_proposal: true,
        },
        { meta: choice.meta, userMessage: choice.content },
      );
    },
  };
}

function buildGoogleToolEntries(): ToolIndexEntry[] {
  const entries: ToolIndexEntry[] = [];

  entries.push({
    name: "list_google_calendar_events",
    category: "google",
    description:
      "List events from the signed-in user's Google Calendar. Use for schedule, meetings, and availability questions.",
    displayLabel: "List calendar events",
    isWrite: false,
    inputSchema: listCalendarEventsSchema,
    execute: async (ctx, args) => {
      if (!ctx.organizationId || !ctx.userId) return contextUnavailable("Calendar");
      const parsed = parse(listCalendarEventsSchema, args);
      if ("failResult" in parsed) return parsed.failResult;
      const input = parsed.data;

      const result = await executeListGoogleCalendarEventsTool({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        timeRange: input.time_range,
        startDate: input.start_date,
        endDate: input.end_date,
        textQuery: input.text_query,
        maxResults: input.max_results,
      });

      if ("error" in result) return fail(result.error, { result });

      const meta = Array.isArray(result.events)
        ? {
            type: "calendar_list" as const,
            events: result.events.map((event) => ({
              id: event.id,
              summary: event.summary,
              start: event.start,
              end: event.end,
              htmlLink: event.htmlLink,
            })),
            timeMin: result.timeMin,
            timeMax: result.timeMax,
          }
        : undefined;

      return ok(result, { meta });
    },
  });

  entries.push({
    name: "create_google_calendar_event",
    category: "google",
    description:
      "Create a meeting on the signed-in user's Google Calendar. Use when the user asks to schedule or book a meeting/call.",
    displayLabel: "Create calendar event",
    isWrite: true,
    inputSchema: createCalendarEventSchema,
    execute: async (ctx, args) => {
      if (!ctx.organizationId || !ctx.userId) return contextUnavailable("Calendar");
      const parsed = parse(createCalendarEventSchema, args);
      if ("failResult" in parsed) return parsed.failResult;
      const input = parsed.data;

      const result = await executeCreateGoogleCalendarEventTool({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        title: input.title,
        startDateTime: input.start_datetime,
        endDateTime: input.end_datetime,
        description: input.description,
        location: input.location,
        attendeeEmails: input.attendee_emails,
        addGoogleMeet: input.add_google_meet,
      });

      if ("error" in result) return fail(result.error, { result });
      return ok(result, { userMessage: result.message });
    },
  });

  entries.push({
    name: "delete_google_calendar_events",
    category: "google",
    description:
      "Cancel or remove meetings on the signed-in user's Google Calendar for a time window (today, tomorrow, this week, or custom dates). Also removes matching Events CRM records. Use when the user clears their schedule, cancels all meetings, or is unavailable — not delete_record alone.",
    displayLabel: "Delete calendar events",
    isWrite: true,
    inputSchema: deleteCalendarEventsSchema,
    execute: async (ctx, args) => {
      if (!ctx.canDelete) return fail(pilotGlobalDeleteDenied(ctx.locale));
      if (!ctx.organizationId || !ctx.userId) return contextUnavailable("Calendar");
      const parsed = parse(deleteCalendarEventsSchema, args);
      if ("failResult" in parsed) return parsed.failResult;
      const input = parsed.data;

      const result = await executeDeleteGoogleCalendarEventsTool({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        timeRange: input.time_range,
        startDate: input.start_date,
        endDate: input.end_date,
        eventIds: input.event_ids,
        textQuery: input.text_query,
        maxResults: input.max_results,
      });

      if ("error" in result) return fail(result.error, { result });

      const titles =
        result.deleted_titles.length > 0
          ? ` (${result.deleted_titles.slice(0, 5).join(", ")}${result.deleted_titles.length > 5 ? ", …" : ""})`
          : "";
      const warningNote =
        result.warnings.length > 0
          ? ` Some items could not be removed: ${result.warnings.slice(0, 2).join(" ")}`
          : "";
      const userMessage = `${result.message}${titles}.${warningNote}`.trim();
      return ok(result, { userMessage });
    },
  });

  entries.push({
    name: "update_google_calendar_events",
    category: "google",
    description:
      "Reschedule or move meetings on the signed-in user's Google Calendar for a time window. Shifts by offset_minutes (e.g. 30 later, -60 earlier) or moves to target_date keeping each meeting's clock time. Also updates matching Events CRM records. Use for batch move/reschedule — not update_record alone.",
    displayLabel: "Update calendar events",
    isWrite: true,
    inputSchema: updateCalendarEventsSchema,
    execute: async (ctx, args) => {
      if (!ctx.canUpdate) return fail(pilotGlobalUpdateDenied(ctx.locale));
      if (!ctx.organizationId || !ctx.userId) return contextUnavailable("Calendar");
      const parsed = parse(updateCalendarEventsSchema, args);
      if ("failResult" in parsed) return parsed.failResult;
      const input = parsed.data;

      if (
        input.offset_minutes == null &&
        !input.target_date?.trim() &&
        !input.target_date_phrase?.trim() &&
        !input.target_start_wall?.trim()
      ) {
        return fail("Provide offset_minutes, target_date, target_date_phrase, or target_start_wall.");
      }

      const result = await executeUpdateGoogleCalendarEventsTool({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        timeRange: input.time_range,
        startDate: input.start_date,
        endDate: input.end_date,
        eventIds: input.event_ids,
        textQuery: input.text_query,
        maxResults: input.max_results,
        offsetMinutes: input.offset_minutes,
        targetDate: input.target_date,
        targetDatePhrase: input.target_date_phrase,
        targetStartWall: input.target_start_wall,
        userMessage: ctx.userMessage,
      });

      if ("error" in result) return fail(result.error, { result });

      const titles =
        result.updated_titles.length > 0
          ? ` (${result.updated_titles.slice(0, 5).join(", ")}${result.updated_titles.length > 5 ? ", …" : ""})`
          : "";
      const warningNote =
        result.warnings.length > 0
          ? ` Some items could not be rescheduled: ${result.warnings.slice(0, 2).join(" ")}`
          : "";
      const userMessage = `${result.message}${titles}.${warningNote}`.trim();
      return ok(result, { userMessage });
    },
  });

  entries.push({
    name: "list_gmail_messages",
    category: "google",
    description:
      "List Gmail across ALL connected Google mailboxes. Use query for historical / operator searches (after:, from:, to:, in:sent, in:anywhere) — NEVER combine with time_range. Use time_range alone only for relative inbox windows (today, this week). Contact recaps: omit time_range; query (from:EMAIL OR to:EMAIL) in:anywhere for sent AND received, or use get_contact_email_history.",
    displayLabel: "List Gmail",
    isWrite: false,
    inputSchema: listGmailMessagesSchema,
    execute: async (ctx, args) => {
      if (!ctx.organizationId || !ctx.userId) return contextUnavailable("Gmail");
      const parsed = parse(listGmailMessagesSchema, args);
      if ("failResult" in parsed) return parsed.failResult;
      const input = parsed.data;

      const hasExplicitSearch = Boolean(
        input.query?.trim() || input.person_name?.trim(),
      );

      const result = await executeListGmailMessagesTool({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        // Pass through; resolveGmailSearchQuery ignores time_range when query/person_name is set.
        timeRange: input.time_range,
        personName: input.person_name,
        query: input.query,
        maxResults: input.max_results,
      });

      if ("error" in result) return fail(result.error, { result });

      let meta;
      let userMessage;
      if (Array.isArray(result.messages)) {
        const resolvedQuery =
          typeof result.resolved_query === "string"
            ? result.resolved_query
            : input.query;
        const appliedRange =
          typeof result.time_range_applied === "string"
            ? result.time_range_applied
            : null;
        meta = buildPilotGmailListMeta({
          messages: result.messages,
          // Never default to "today" when an explicit query/person search was used.
          timeRange: appliedRange ?? (hasExplicitSearch ? null : "today"),
          query: resolvedQuery,
        });
        userMessage = formatGmailListUserMessage(meta, ctx.locale);
      }

      return ok(result, { meta, userMessage });
    },
  });

  entries.push({
    name: "get_gmail_message",
    category: "google",
    description: "Read a single Gmail message by id (from list_gmail_messages). Returns subject, headers, and body text.",
    displayLabel: "Read Gmail",
    isWrite: false,
    inputSchema: getGmailMessageSchema,
    execute: async (ctx, args) => {
      if (!ctx.organizationId || !ctx.userId) return contextUnavailable("Gmail");
      const parsed = parse(getGmailMessageSchema, args);
      if ("failResult" in parsed) return parsed.failResult;

      const result = await executeGetGmailMessageTool({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        messageId: parsed.data.message_id,
      });

      if ("error" in result) return fail(result.error, { result });
      return ok(result);
    },
  });

  entries.push({
    name: "get_contact_email_history",
    category: "google",
    description:
      "Fetch recent Gmail threads with a CRM contact (resolves email from contact_id/person_name). Returns threads with bodies plus last_inbound_at / last_outbound_at. Use those timestamps to tell active unanswered threads from older positive replies. Prefer this over list_gmail_messages for contact recaps.",
    displayLabel: "Contact email history",
    isWrite: false,
    inputSchema: getContactEmailHistorySchema,
    execute: async (ctx, args) => {
      if (!ctx.organizationId || !ctx.userId) return contextUnavailable("Gmail");
      const parsed = parse(getContactEmailHistorySchema, args);
      if ("failResult" in parsed) return parsed.failResult;
      const input = parsed.data;

      const result = await executeGetContactEmailHistoryTool({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        schemas: ctx.schemas,
        contactId: input.contact_id,
        email: input.email,
        personName: input.person_name,
        maxThreads: input.max_threads,
      });

      if ("error" in result) return fail(result.error, { result });
      const userMessage =
        result.thread_count > 0
          ? `Found ${result.thread_count} recent thread${result.thread_count === 1 ? "" : "s"} with ${result.contact_name || result.contact_email || "this contact"}.`
          : `No Gmail threads found for ${result.contact_name || result.contact_email || "this contact"}.`;
      return ok(result, { userMessage });
    },
  });

  entries.push({
    name: "send_gmail_message",
    category: "google",
    description: "Send an email from the signed-in user's Gmail account. Use only when the user explicitly asks to send or reply.",
    displayLabel: "Send Gmail",
    isWrite: true,
    inputSchema: sendGmailMessageSchema,
    execute: async (ctx, args) => {
      if (!ctx.organizationId || !ctx.userId) return contextUnavailable("Gmail");
      const parsed = parse(sendGmailMessageSchema, args);
      if ("failResult" in parsed) return parsed.failResult;
      const input = parsed.data;

      const result = await executeSendGmailMessageTool({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        to: input.to,
        subject: input.subject,
        body: input.body,
        threadId: input.thread_id,
        inReplyToMessageId: input.in_reply_to_message_id,
      });

      if ("error" in result) return fail(result.error, { result });
      return ok(result, { userMessage: result.message });
    },
  });

  entries.push({
    name: "search_google_drive",
    category: "google",
    description:
      "Search workspace Google Drive or list a folder's contents. Omit query and folder_id to list recent shared files. Use query for keyword search, including named-record briefings (person/company name). When the user asks what's inside a folder: first search with the folder name as query, then call again with folder_id from the matching folder result.",
    displayLabel: "Search Drive",
    isWrite: false,
    inputSchema: searchGoogleDriveSchema,
    execute: async (ctx, args) => {
      if (!ctx.organizationId) return contextUnavailable("Drive");
      if (!ctx.googleDriveConnected) {
        return fail(
          "Google Drive is not connected for this workspace. Ask an admin to connect it in Setup → Integrations.",
        );
      }
      const parsed = parse(searchGoogleDriveSchema, args);
      if ("failResult" in parsed) return parsed.failResult;
      const input = parsed.data;

      const resolved = resolveDriveToolQuery({
        llmQuery: input.query,
        userMessage: ctx.userMessage,
      });
      if (!resolved.ok) return fail(resolved.error);
      const query = resolved.query;
      const folderId = input.folder_id?.trim() || undefined;

      const result = await executeSearchGoogleDriveTool({
        organizationId: ctx.organizationId,
        query,
        folderId,
        maxResults: input.max_results,
      });

      if ("error" in result) return fail(result.error, { result });

      let meta;
      let userMessage;
      if (Array.isArray(result.files)) {
        meta = buildPilotDriveListMeta({
          files: result.files.map((file) => ({
            id: file.id,
            name: file.name,
            mimeType: file.mimeType,
            modifiedTime: file.modifiedTime,
            webViewLink: file.link,
            excerpt: file.excerpt,
            isFolder: file.is_folder ?? false,
          })),
          query: folderId ? undefined : query,
          folderId,
          folderName: result.folder_name,
        });
        userMessage = formatDriveListUserMessage(meta, ctx.locale);
      }

      return ok(result, { meta, userMessage });
    },
  });

  entries.push({
    name: "read_google_drive_file",
    category: "google",
    description: "Read full text from a workspace Google Drive file by file_id. Use when the user asks what a PDF or document says, or when retrieved context lists a file without excerpt.",
    displayLabel: "Read Drive file",
    isWrite: false,
    inputSchema: readGoogleDriveFileSchema,
    execute: async (ctx, args) => {
      if (!ctx.organizationId) return contextUnavailable("Drive");
      if (!ctx.googleDriveConnected) {
        return fail(
          "Google Drive is not connected for this workspace. Ask an admin to connect it in Setup → Integrations.",
        );
      }
      const parsed = parse(readGoogleDriveFileSchema, args);
      if ("failResult" in parsed) return parsed.failResult;

      const result = await executeReadGoogleDriveFileTool({
        organizationId: ctx.organizationId,
        fileId: parsed.data.file_id,
      });

      if ("error" in result) return fail(result.error, { result });
      return ok(result);
    },
  });

  return entries;
}

function buildRegistryToolEntries(): ToolIndexEntry[] {
  const entries: ToolIndexEntry[] = [];

  entries.push({
    name: "enrich_company",
    category: "registry",
    description:
      "Enrich an existing Companies record from the French registry (SIREN, address, legal form, etc.). Use record_name or record_id from context. Returns disambiguation when multiple registry matches.",
    displayLabel: "Enrich company",
    isWrite: true,
    inputSchema: enrichCompanySchema,
    execute: async (ctx, args) => {
      if (!ctx.organizationId || !ctx.userId) return registryContextUnavailable();
      if (!ctx.registryEnabled) return registryDisabledResponse(ctx);
      const companiesSchema = findSchema(ctx.schemas, "Companies");
      if (!companiesSchema) return fail("Companies object is not available in this workspace.");
      if (!ctx.canUpdate) return fail(pilotGlobalUpdateDenied(ctx.locale));

      const parsed = parse(enrichCompanySchema, args);
      if ("failResult" in parsed) return parsed.failResult;
      const input = parsed.data;

      const result = await executeEnrichCompanyTool({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        companySchema: companiesSchema,
        locale: ctx.locale,
        recordId: input.record_id,
        recordName: input.record_name,
        siren: input.siren,
        name: input.name,
        address: input.address,
      });

      if ("error" in result) return fail(result.error, { result });
      return ok(result, { userMessage: typeof result.message === "string" ? result.message : undefined });
    },
  });

  entries.push({
    name: "search_registry_companies",
    category: "registry",
    description: "Search French registry companies by name, SIREN, or SIRET. Returns matches only — never creates CRM records until the user confirms.",
    displayLabel: "Search registry",
    isWrite: false,
    inputSchema: searchRegistryCompaniesSchema,
    execute: async (ctx, args) => {
      if (!ctx.organizationId || !ctx.userId) return registryContextUnavailable();
      if (!ctx.registryEnabled) return registryDisabledResponse(ctx);

      const parsed = parse(searchRegistryCompaniesSchema, args);
      if ("failResult" in parsed) return parsed.failResult;
      const input = parsed.data;

      const result = await executeSearchRegistryCompaniesTool({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        query: input.query,
        perPage: input.max_results,
      });

      if ("error" in result) return fail(result.error, { result });
      return ok(result, { userMessage: typeof result.message === "string" ? result.message : undefined });
    },
  });

  entries.push({
    name: "list_registry_dirigeants",
    category: "registry",
    description: "List officers (dirigeants) from the French registry for a Companies record. Does not create Contacts until import_registry_contacts.",
    displayLabel: "List dirigeants",
    isWrite: false,
    inputSchema: listRegistryDirigeantsSchema,
    execute: async (ctx, args) => {
      if (!ctx.organizationId || !ctx.userId) return registryContextUnavailable();
      if (!ctx.registryEnabled) return registryDisabledResponse(ctx);
      const companiesSchema = findSchema(ctx.schemas, "Companies");
      if (!companiesSchema) return fail("Companies object is not available in this workspace.");

      const parsed = parse(listRegistryDirigeantsSchema, args);
      if ("failResult" in parsed) return parsed.failResult;
      const input = parsed.data;

      const result = await executeListRegistryDirigeantsTool({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        companySchema: companiesSchema,
        recordId: input.record_id,
        recordName: input.record_name,
        siren: input.siren,
      });

      if ("error" in result) return fail(result.error, { result });
      return ok(result, { userMessage: typeof result.message === "string" ? result.message : undefined });
    },
  });

  entries.push({
    name: "import_registry_contacts",
    category: "registry",
    description: "Import selected registry dirigeants as Contacts linked to a Company. Use keys from list_registry_dirigeants.",
    displayLabel: "Import contacts",
    isWrite: true,
    inputSchema: importRegistryContactsSchema,
    execute: async (ctx, args) => {
      if (!ctx.organizationId || !ctx.userId) return registryContextUnavailable();
      if (!ctx.registryEnabled) return registryDisabledResponse(ctx);
      const companiesSchema = findSchema(ctx.schemas, "Companies");
      const contactsSchema = findSchema(ctx.schemas, "Contacts");
      if (!companiesSchema || !contactsSchema) {
        return fail("Companies and Contacts must be available in this workspace.");
      }
      if (!ctx.canCreate) return fail(pilotGlobalCreateDenied(ctx.locale));

      const parsed = parse(importRegistryContactsSchema, args);
      if ("failResult" in parsed) return parsed.failResult;
      const input = parsed.data;

      const result = await executeImportRegistryContactsTool({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        companySchema: companiesSchema,
        contactsSchema,
        recordId: input.record_id,
        recordName: input.record_name,
        dirigeantKeys: input.dirigeant_keys,
      });

      if ("error" in result) return fail(result.error, { result });
      return ok(result, { userMessage: typeof result.message === "string" ? result.message : undefined });
    },
  });

  entries.push({
    name: "query_bodacc_events",
    category: "registry",
    description: "Fetch BODACC legal announcements for a Companies record. Stores pending events; does not apply changes until approved.",
    displayLabel: "Query BODACC",
    isWrite: false,
    inputSchema: queryBodaccEventsSchema,
    execute: async (ctx, args) => {
      if (!ctx.organizationId || !ctx.userId) return registryContextUnavailable();
      if (!ctx.registryEnabled) return registryDisabledResponse(ctx);
      const companiesSchema = findSchema(ctx.schemas, "Companies");
      if (!companiesSchema) return fail("Companies object is not available in this workspace.");

      const parsed = parse(queryBodaccEventsSchema, args);
      if ("failResult" in parsed) return parsed.failResult;
      const input = parsed.data;

      const result = await executeQueryBodaccEventsTool({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        companySchema: companiesSchema,
        recordId: input.record_id,
        recordName: input.record_name,
      });

      if ("error" in result) return fail(result.error, { result });
      return ok(result, { userMessage: typeof result.message === "string" ? result.message : undefined });
    },
  });

  entries.push({
    name: "approve_registry_changes",
    category: "registry",
    description: "Apply pending registry field updates or mark BODACC events as applied after user confirmation.",
    displayLabel: "Approve registry changes",
    isWrite: true,
    inputSchema: approveRegistryChangesSchema,
    execute: async (ctx, args) => {
      if (!ctx.organizationId || !ctx.userId) return registryContextUnavailable();
      if (!ctx.registryEnabled) return registryDisabledResponse(ctx);
      const companiesSchema = findSchema(ctx.schemas, "Companies");
      if (!companiesSchema) return fail("Companies object is not available in this workspace.");
      if (!ctx.canUpdate) return fail(pilotGlobalUpdateDenied(ctx.locale));

      const parsed = parse(approveRegistryChangesSchema, args);
      if ("failResult" in parsed) return parsed.failResult;
      const input = parsed.data;

      const result = await executeApproveRegistryChangesTool({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        companySchema: companiesSchema,
        locale: ctx.locale,
        recordId: input.record_id,
        recordName: input.record_name,
        eventIds: input.event_ids,
        fieldApiNames: input.field_api_names,
      });

      if ("error" in result) return fail(result.error, { result });
      return ok(result, { userMessage: typeof result.message === "string" ? result.message : undefined });
    },
  });

  entries.push({
    name: "dismiss_registry_changes",
    category: "registry",
    description: "Dismiss pending BODACC events or skip deferred registry field updates the user rejected.",
    displayLabel: "Dismiss registry changes",
    isWrite: true,
    inputSchema: dismissRegistryChangesSchema,
    execute: async (ctx, args) => {
      if (!ctx.organizationId || !ctx.userId) return registryContextUnavailable();
      if (!ctx.registryEnabled) return registryDisabledResponse(ctx);
      const companiesSchema = findSchema(ctx.schemas, "Companies");
      if (!companiesSchema) return fail("Companies object is not available in this workspace.");

      const parsed = parse(dismissRegistryChangesSchema, args);
      if ("failResult" in parsed) return parsed.failResult;
      const input = parsed.data;

      const result = await executeDismissRegistryChangesTool({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        companySchema: companiesSchema,
        locale: ctx.locale,
        recordId: input.record_id,
        recordName: input.record_name,
        eventIds: input.event_ids,
      });

      if ("error" in result) return fail(result.error, { result });
      return ok(result, { userMessage: typeof result.message === "string" ? result.message : undefined });
    },
  });

  return entries;
}

/**
 * Live view, Google, and French registry ToolIndexEntry wrappers — same names,
 * executors, and permission gates as `createPilotAiTools` (pilot-tools.ts).
 *
 * Registry entries are only included when the registry integration is
 * available for this workspace/turn (mirrors createPilotAiTools's
 * `registryToolsEnabled` gate). Google entries are always registered; write
 * gates (canCreate/Update/Delete) and the Drive connection check run at
 * execute time against the live per-turn ToolRegistryContext, matching the
 * fat-tool behavior exactly.
 */
export function buildActionToolEntries(
  ctx: Pick<ToolRegistryContext, "organizationId" | "userId" | "registryEnabled">,
): ToolIndexEntry[] {
  const entries: ToolIndexEntry[] = [
    buildLiveViewEntry(),
    buildEmailComposeEntry(),
    buildPrepareFollowupBatchEntry(),
    buildStartCompanyCreateEntry(),
    ...buildGoogleToolEntries(),
  ];

  const registryToolsEnabled = Boolean(ctx.organizationId && ctx.userId && ctx.registryEnabled);
  if (registryToolsEnabled) {
    entries.push(...buildRegistryToolEntries());
  }

  return entries;
}

/** Recorded step names/labels for parity with createPilotAiTools' onStep events. */
export const ACTION_TOOL_STEP_LABELS: Record<string, string> = {
  create_live_view: "Create live view",
  open_email_compose: "Open email compose",
  prepare_followup_batch: "Prepare follow-up batch",
  start_company_create: "Create company",
  list_google_calendar_events: PILOT_GOOGLE_TOOL_NAMES.calendarList,
  create_google_calendar_event: PILOT_GOOGLE_TOOL_NAMES.calendarCreate,
  delete_google_calendar_events: PILOT_GOOGLE_TOOL_NAMES.calendarDelete,
  update_google_calendar_events: PILOT_GOOGLE_TOOL_NAMES.calendarUpdate,
  list_gmail_messages: PILOT_GOOGLE_TOOL_NAMES.gmailList,
  get_gmail_message: PILOT_GOOGLE_TOOL_NAMES.gmailRead,
  get_contact_email_history: PILOT_GOOGLE_TOOL_NAMES.gmailContactHistory,
  send_gmail_message: PILOT_GOOGLE_TOOL_NAMES.gmailSend,
  search_google_drive: PILOT_GOOGLE_TOOL_NAMES.driveSearch,
  read_google_drive_file: PILOT_GOOGLE_TOOL_NAMES.driveRead,
  enrich_company: PILOT_REGISTRY_TOOL_NAMES.enrichCompany,
  search_registry_companies: PILOT_REGISTRY_TOOL_NAMES.searchCompanies,
  list_registry_dirigeants: PILOT_REGISTRY_TOOL_NAMES.listDirigeants,
  import_registry_contacts: PILOT_REGISTRY_TOOL_NAMES.importContacts,
  query_bodacc_events: PILOT_REGISTRY_TOOL_NAMES.queryBodacc,
  approve_registry_changes: PILOT_REGISTRY_TOOL_NAMES.approveChanges,
  dismiss_registry_changes: PILOT_REGISTRY_TOOL_NAMES.dismissChanges,
};
