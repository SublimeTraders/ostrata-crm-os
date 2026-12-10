import { toApiName } from "@/lib/workspace/api-name";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import {
  countRecordsInputSchema,
  executeCountRecords,
} from "@/lib/ai/tool-registry/executors/count-records";
import {
  executeGetRecord,
  getRecordInputSchema,
} from "@/lib/ai/tool-registry/executors/get-record";
import {
  executeGetRecordBriefing,
  getRecordBriefingInputSchema,
} from "@/lib/ai/tool-registry/executors/get-record-briefing";
import {
  executeSearchRecords,
  searchRecordsInputSchema,
} from "@/lib/ai/tool-registry/executors/search-records";
import {
  executeFindOverdueTasks,
  findOverdueTasksInputSchema,
} from "@/lib/ai/tool-registry/executors/find-overdue-tasks";
import {
  createRecordInputSchema,
  executeCreateRecord,
} from "@/lib/ai/tool-registry/executors/create-record";
import {
  createRelatedRecordsInputSchema,
  executeCreateRelatedRecords,
} from "@/lib/ai/tool-registry/executors/create-related-records";
import {
  executeUpdateRecord,
  updateRecordInputSchema,
} from "@/lib/ai/tool-registry/executors/update-record";
import {
  deleteRecordInputSchema,
  executeDeleteRecord,
} from "@/lib/ai/tool-registry/executors/delete-record";
import {
  executeGroupByRecords,
  groupByRecordsInputSchema,
} from "@/lib/ai/tool-registry/executors/group-by-records";
import {
  executeCreateNote,
  executeQueryNotes,
  createNoteInputSchema,
  queryNotesInputSchema,
} from "@/lib/ai/tool-registry/executors/notes";
import {
  executeResolveDatetime,
  resolveDatetimeInputSchema,
} from "@/lib/ai/tool-registry/executors/resolve-datetime";
import type {
  ToolIndexEntry,
  ToolRegistryContext,
} from "@/lib/ai/tool-registry/types";

/** Sanitize object apiName for tool suffixes (snake-ish, stable). */
export function toolObjectSuffix(schema: Pick<CustomObjectSchemaListItem, "apiName" | "name">): string {
  const raw = (schema.apiName || toApiName(schema.name)).trim();
  return raw
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .toLowerCase();
}

/**
 * CRM tool index entries. One generic tool per operation, each taking
 * `object_name` — the workspace schema lives once in the system prompt, so
 * per-object variants (count_contacts, find_many_deals, …) would only repeat
 * every field list on every model step.
 */
export function buildCrmToolEntries(
  _schemas: CustomObjectSchemaListItem[],
  options: {
    canCreate: boolean;
    canUpdate: boolean;
    canDelete: boolean;
    allowWrites: boolean;
  },
): ToolIndexEntry[] {
  const entries: ToolIndexEntry[] = [];
  const writesAllowed = options.allowWrites;

  entries.push({
    name: "resolve_datetime",
    category: "metadata",
    description:
      "Resolve relative dates/times to ISO using the user's timezone clock. Call before create_record / update_record whenever the user says today, tomorrow, demain, hier, next Friday, dans 3 jours, etc. Copy the returned `date` (YYYY-MM-DD) into date fields — never invent a year or month.",
    displayLabel: "Date / time",
    isWrite: false,
    inputSchema: resolveDatetimeInputSchema,
    execute: executeResolveDatetime,
  });

  entries.push({
    name: "count_records",
    category: "database",
    description:
      "Exact SQL COUNT(*) for one object. Pass object_name (display or apiName). REQUIRED for how-many / combien / total questions — never use search_records for totals (those are display-capped).",
    displayLabel: "Count records",
    isWrite: false,
    inputSchema: countRecordsInputSchema,
    execute: executeCountRecords,
  });

  entries.push({
    name: "search_records",
    category: "database",
    description:
      "Find or list records with filters on any object. text_search (name/title) ANDs with field_filters — keep both when the user names a record and a stage/status/date. When has_more is true, re-call with offset += limit until false. For a named person/account omit object_name unless a type was named. Display-capped — use count_records for totals. If ≤5 hits, result includes records[].fields; for a full dossier call get_record_briefing.",
    displayLabel: "Search records",
    isWrite: false,
    inputSchema: searchRecordsInputSchema,
    execute: executeSearchRecords,
  });

  entries.push({
    name: "find_overdue_tasks",
    category: "database",
    description:
      "Overdue Tasks: due_date before today and status not done (blank status counts). Prefer this over hand-built search_records for overdue / en retard. count_only=true for totals only. When has_more is true, call again with offset += limit until false — page fully before drafting. Optional text_search ANDs with overdue filters (title/name). Then get_contact_email_history + prepare_followup_batch.",
    displayLabel: "Find overdue tasks",
    isWrite: false,
    inputSchema: findOverdueTasksInputSchema,
    execute: executeFindOverdueTasks,
  });

  entries.push({
    name: "get_record",
    category: "database",
    description:
      "Read one record's full fields including stored AI Insights and AI score. Pass record_id from search_records (preferred) or record_name + object_name. Use get_record_briefing when the user wants everything about a named account (notes, Drive, Gmail too).",
    displayLabel: "Get record",
    isWrite: false,
    inputSchema: getRecordInputSchema,
    execute: executeGetRecord,
  });

  entries.push({
    name: "get_record_briefing",
    category: "database",
    description:
      "Named-record dossier in one call: CRM fields, stored AI insights/score, related records, notes, attachments, Drive, Gmail. Prefer this over chaining query_notes + Gmail + Drive. Pass record_id from search_records or record_name. Then write a structured briefing from the returned JSON — do not reply with only the search caption.",
    displayLabel: "Record briefing",
    isWrite: false,
    inputSchema: getRecordBriefingInputSchema,
    execute: executeGetRecordBriefing,
  });

  entries.push({
    name: "group_by_records",
    category: "database",
    description:
      "Exact SQL GROUP BY COUNT(*) for one object and field (e.g. deals by stage, contacts by country). Use for by/per/breakdown questions instead of pulling every record.",
    displayLabel: "Group records",
    isWrite: false,
    inputSchema: groupByRecordsInputSchema,
    execute: executeGroupByRecords,
  });

  if (writesAllowed && options.canCreate) {
    entries.push({
      name: "create_record",
      category: "database",
      description:
        "Create a new record on an object type. Provide field values using api names from the schema (e.g. first_name, email, stage). For relative dates (tomorrow, demain, next Friday), call resolve_datetime first and copy the returned `date` (YYYY-MM-DD). The server also overwrites date fields from the user message.",
      displayLabel: "Create record",
      isWrite: true,
      inputSchema: createRecordInputSchema,
      execute: executeCreateRecord,
    });

    entries.push({
      name: "create_related_records",
      category: "database",
      description:
        "Create SEVERAL linked records in ONE call (e.g. a contact at a new company plus a quote and its quote items). Steps run in dependency order; later steps reference earlier records with {{temp_id}} in lookup fields (replaced by the created record's name). Use this instead of multiple create_record calls — and instead of start_company_create — whenever one request creates 2+ related records. Partial results are reported honestly (created records stay).",
      displayLabel: "Create linked records",
      isWrite: true,
      inputSchema: createRelatedRecordsInputSchema,
      execute: executeCreateRelatedRecords,
    });
  }

  if (writesAllowed && options.canUpdate) {
    entries.push({
      name: "update_record",
      category: "database",
      description:
        "Update existing record FIELDS only (phone, stage, company, …). NEVER for notes — notes are create_note, not Description. Provide record_name (or record_id) and only the fields to change. For relative dates, call resolve_datetime first and copy `date`.",
      displayLabel: "Update record",
      isWrite: true,
      inputSchema: updateRecordInputSchema,
      execute: executeUpdateRecord,
    });
  }

  if (writesAllowed && options.canDelete) {
    entries.push({
      name: "delete_record",
      category: "database",
      description:
        "Delete an existing record from an object type. Prefer record_name from visible results; use record_id when available.",
      displayLabel: "Delete record",
      isWrite: true,
      inputSchema: deleteRecordInputSchema,
      execute: executeDeleteRecord,
    });
  }

  entries.push({
    name: "query_notes",
    category: "database",
    description:
      "List or search record notes (timeline on each record, not a schema field). To read notes on a person/record: pass record_id and omit query. Never search note bodies for the person's name. Use query only to search note text across records.",
    displayLabel: "Query notes",
    isWrite: false,
    inputSchema: queryNotesInputSchema,
    execute: executeQueryNotes,
  });

  if (writesAllowed && options.canUpdate) {
    entries.push({
      name: "create_note",
      category: "database",
      description:
        "NOTE TOOL — timeline note (Notes tab), NEVER Description/update_record. Requires object_name, record_id, body. For email summaries: search the contact, list Gmail with (from:EMAIL OR to:EMAIL) sent AND received, write the real recap, then create_note. Do not invent a Notes object.",
      displayLabel: "Note",
      isWrite: true,
      inputSchema: createNoteInputSchema,
      execute: executeCreateNote,
    });
  }

  return entries;
}
