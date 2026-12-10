"use server";

import { unstable_noStore } from "next/cache";

import {
  buildBridgeResponse,
  isLiveViewBridgeRequest,
  type LiveViewBridgeResponse,
} from "@/lib/live-views/bridge-protocol";
import { getAppLocale } from "@/lib/i18n/locale";
import { getLiveViewById } from "@/lib/live-views/live-views-db";
import {
  assertCanCreateRecord,
  assertCanDeleteRecord,
  assertCanUpdateRecord,
  assertCanViewSchema,
} from "@/lib/operations/member-record-permissions";
import { stripUnreadableCustomData } from "@/lib/workspace/permission-resolution";
import { mapValuesToSchemaFields } from "@/lib/operations/field-values";
import { normalizePilotRecordValuesForSave } from "@/lib/operations/normalize-pilot-record-values";
import { resolveLookupFieldValuesForCreate } from "@/lib/operations/resolve-lookup-fields-for-create";
import { createClient } from "@/lib/supabase/server";
import { getMemberPermissionCapabilities } from "@/lib/workspace/member-permissions";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";
import { listRelatedRecords } from "@/lib/workspace/related-records";
import {
  createPilotRecord,
  deletePilotRecord,
  listPilotRecords,
  loadPilotSchemas,
  searchLookupRecords,
} from "@/lib/workspace/pilot-records";
import { assertCanViewLookupTarget } from "@/lib/workspace/lookup-view-permission";

export async function handleLiveViewBridgeAction(
  viewId: string,
  payload: unknown,
): Promise<LiveViewBridgeResponse> {
  unstable_noStore();

  if (!isLiveViewBridgeRequest(payload)) {
    return buildBridgeResponse("invalid", { ok: false, error: "Invalid bridge request" });
  }

  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();

  if (payload.type === "search_lookup_records") {
    const targetSchemaId = payload.targetSchemaId.trim();
    if (!targetSchemaId) {
      return buildBridgeResponse(payload.requestId, {
        ok: false,
        error: "Lookup target object not found.",
      });
    }

    // Live-view check, view-permission check, and search run in parallel to
    // keep lookups fast; results are only returned when both checks pass
    // (Users/owner/assignee lookups are exempt — they resolve from members).
    const [viewResult, viewDenied, result] = await Promise.all([
      getLiveViewById(supabase, viewId, membership.userId),
      getAppLocale().then((locale) =>
        assertCanViewLookupTarget(supabase, {
          organizationId: membership.organizationId,
          userId: membership.userId,
          targetSchemaId,
          fieldApiName: payload.fieldApiName,
          locale,
        }),
      ),
      searchLookupRecords(supabase, {
        organizationId: membership.organizationId,
        targetSchemaId,
        query: payload.query,
        limit: Math.min(Math.max(payload.limit ?? 5, 1), 1000),
        offset: Math.max(0, payload.offset ?? 0),
        fieldApiName: payload.fieldApiName,
      }),
    ]);

    if (!viewResult.ok) {
      return buildBridgeResponse(payload.requestId, {
        ok: false,
        error: viewResult.error,
      });
    }

    if (viewDenied) {
      return buildBridgeResponse(payload.requestId, {
        ok: false,
        error: viewDenied,
      });
    }

    if (!result.ok) {
      return buildBridgeResponse(payload.requestId, {
        ok: false,
        error: result.error,
      });
    }

    return buildBridgeResponse(payload.requestId, {
      ok: true,
      data: { records: result.records, hasMore: result.hasMore },
    });
  }

  const viewResult = await getLiveViewById(supabase, viewId, membership.userId);
  if (!viewResult.ok) {
    return buildBridgeResponse(payload.requestId, {
      ok: false,
      error: viewResult.error,
    });
  }

  const { schemas, error: schemaError } = await loadPilotSchemas(
    supabase,
    membership.organizationId,
  );
  if (schemaError || !schemas) {
    return buildBridgeResponse(payload.requestId, {
      ok: false,
      error: schemaError ?? "Could not load schemas",
    });
  }

  const capabilities = await getMemberPermissionCapabilities(
    supabase,
    membership.organizationId,
    membership.userId,
  );

  try {
    if (payload.type === "fetch_related_records") {
      const childSchema = schemas.find((item) => item.id === payload.childSchemaId);
      if (!childSchema) {
        return buildBridgeResponse(payload.requestId, {
          ok: false,
          error: "Related object not found.",
        });
      }

      const viewDenied = assertCanViewSchema(capabilities, childSchema.id);
      if (viewDenied) {
        return buildBridgeResponse(payload.requestId, { ok: false, error: viewDenied });
      }

      const related = await listRelatedRecords(supabase, {
        organizationId: membership.organizationId,
        parentRecordId: payload.parentRecordId,
        childSchema,
        fieldApiName: payload.fieldApiName,
        limit: Math.min(payload.limit ?? 50, 100),
      });

      if (!related.ok) {
        return buildBridgeResponse(payload.requestId, {
          ok: false,
          error: related.error,
        });
      }

      const records = related.records.map((record) => {
        const stringified: Record<string, string> = {};
        for (const [key, value] of Object.entries(record.customData)) {
          if (value == null) continue;
          stringified[key] = String(value);
        }
        const customData = stripUnreadableCustomData(
          childSchema.id,
          childSchema.fields,
          stringified,
          capabilities,
        );
        return {
          id: record.id,
          name: record.name,
          schemaId: childSchema.id,
          schemaName: childSchema.name,
          customData,
          createdAt: record.createdAt,
          updatedAt: record.updatedAt,
        };
      });

      return buildBridgeResponse(payload.requestId, {
        ok: true,
        data: { records, totalCount: records.length },
      });
    }

    const schema = schemas.find((s) => s.id === payload.schemaId);
    if (!schema) {
      return buildBridgeResponse(payload.requestId, {
        ok: false,
        error: "Unknown schema",
      });
    }

    if (payload.type === "fetch_records") {
      const viewDenied = assertCanViewSchema(capabilities, schema.id);
      if (viewDenied) {
        return buildBridgeResponse(payload.requestId, { ok: false, error: viewDenied });
      }

      const limit = Math.min(payload.limit ?? 100, 100);
      const listed = await listPilotRecords(supabase, {
        organizationId: membership.organizationId,
        schema,
        limit,
      });
      if (!listed.ok) {
        return buildBridgeResponse(payload.requestId, {
          ok: false,
          error: listed.error,
        });
      }

      const records = listed.records.map((record) => {
        const stringified: Record<string, string> = {};
        for (const [key, value] of Object.entries(record.customData)) {
          if (value == null) continue;
          stringified[key] = String(value);
        }
        const customData = stripUnreadableCustomData(
          schema.id,
          schema.fields,
          stringified,
          capabilities,
        );
        return {
          id: record.id,
          name: record.name,
          schemaId: schema.id,
          schemaName: schema.name,
          customData,
          createdAt: record.createdAt,
          updatedAt: record.updatedAt,
        };
      });

      return buildBridgeResponse(payload.requestId, {
        ok: true,
        data: {
          records,
          totalCount: records.length,
          hasMore: records.length >= limit,
        },
      });
    }

    if (payload.type === "update_record") {
      const updateDenied = assertCanUpdateRecord(capabilities, schema.id);
      if (updateDenied) {
        return buildBridgeResponse(payload.requestId, { ok: false, error: updateDenied });
      }
      const mapped = mapValuesToSchemaFields(payload.values, schema.fields);
      const normalized = normalizePilotRecordValuesForSave(schema.fields, mapped);
      const { updatePilotRecordWithEventCalendarSync } = await import(
        "@/lib/integrations/google/event-calendar-sync"
      );
      const updated = await updatePilotRecordWithEventCalendarSync(supabase, {
        organizationId: membership.organizationId,
        userId: membership.userId,
        schema,
        recordId: payload.recordId,
        values: normalized,
        webhookContext: { source: "live_view", actorUserId: membership.userId },
      });
      if (!updated.ok) {
        return buildBridgeResponse(payload.requestId, {
          ok: false,
          error: updated.error,
        });
      }
      return buildBridgeResponse(payload.requestId, {
        ok: true,
        data: { recordId: payload.recordId },
      });
    }

    if (payload.type === "create_record") {
      const createDenied = assertCanCreateRecord(capabilities, schema.id);
      if (createDenied) {
        return buildBridgeResponse(payload.requestId, { ok: false, error: createDenied });
      }
      const mapped = mapValuesToSchemaFields(payload.values, schema.fields);
      const withLookups = await resolveLookupFieldValuesForCreate(
        supabase,
        membership.organizationId,
        schema,
        mapped,
      );
      if (!withLookups.ok) {
        return buildBridgeResponse(payload.requestId, {
          ok: false,
          error: withLookups.error,
        });
      }
      const normalized = normalizePilotRecordValuesForSave(schema.fields, withLookups.values);
      const created = await createPilotRecord(supabase, {
        organizationId: membership.organizationId,
        userId: membership.userId,
        schema,
        values: normalized,
        webhookContext: { source: "live_view", actorUserId: membership.userId },
      });
      if (!created.ok) {
        return buildBridgeResponse(payload.requestId, {
          ok: false,
          error: created.error,
        });
      }
      return buildBridgeResponse(payload.requestId, {
        ok: true,
        data: { recordId: created.record.id, name: created.record.name },
      });
    }

    if (payload.type === "delete_record") {
      const deleteDenied = assertCanDeleteRecord(capabilities, schema.id);
      if (deleteDenied) {
        return buildBridgeResponse(payload.requestId, { ok: false, error: deleteDenied });
      }
      const deleted = await deletePilotRecord(supabase, {
        organizationId: membership.organizationId,
        schemaId: schema.id,
        recordId: payload.recordId,
        schema,
        webhookContext: { source: "live_view", actorUserId: membership.userId },
        actorUserId: membership.userId,
      });
      if (!deleted.ok) {
        return buildBridgeResponse(payload.requestId, {
          ok: false,
          error: deleted.error,
        });
      }
      return buildBridgeResponse(payload.requestId, {
        ok: true,
        data: { recordId: payload.recordId },
      });
    }

    return buildBridgeResponse(payload.requestId, {
      ok: false,
      error: "Unsupported bridge action",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Bridge action failed";
    return buildBridgeResponse(payload.requestId, { ok: false, error: message });
  }
}
