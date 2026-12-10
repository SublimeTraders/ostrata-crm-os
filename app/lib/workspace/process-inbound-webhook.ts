import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { parsePermissionCapabilities } from "@/lib/workspace/permission-profiles";
import {
  createPilotRecord,
  loadPilotSchemas,
  updatePilotRecord,
} from "@/lib/workspace/pilot-records";
import { sanitizeRecordValues } from "@/lib/workspace/permission-resolution";
import type { ValidatedInboundWebhook } from "@/lib/workspace/inbound-webhooks";
import {
  applyWebhookFieldMapping,
  resolveMatchFieldValue,
} from "@/lib/workspace/webhook-field-mapping";
import { insertWebhookDeliveryLog, updateWebhookDeliveryLog } from "@/lib/workspace/webhook-delivery";
import { resolveWorkspaceActorUserId } from "@/lib/workspace/workspace-actor";

export type ProcessInboundWebhookResult =
  | {
      ok: true;
      status: number;
      body: { record_id: string; action: "created" | "updated" };
      logId: string;
    }
  | { ok: false; status: number; error: string; logId: string | null };

async function loadInboundCapabilities(
  organizationId: string,
  permissionProfileId: string,
) {
  const service = createServiceRoleClient();
  const { data, error } = await service
    .from("permission_profiles")
    .select("permissions")
    .eq("id", permissionProfileId)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return parsePermissionCapabilities(data.permissions);
}

async function findRecordByMatchField(input: {
  organizationId: string;
  schemaId: string;
  fieldApiName: string;
  value: string;
}): Promise<string | null> {
  const service = createServiceRoleClient();
  const { data, error } = await service
    .from("custom_records")
    .select("id")
    .eq("org_id", input.organizationId)
    .eq("schema_id", input.schemaId)
    .contains("custom_data", { [input.fieldApiName]: input.value })
    .limit(2);

  if (error || !data?.length) {
    return null;
  }

  if (data.length > 1) {
    return null;
  }

  return data[0].id as string;
}

export async function processInboundWebhookRequest(input: {
  webhook: ValidatedInboundWebhook;
  payload: unknown;
}): Promise<ProcessInboundWebhookResult> {
  const service = createServiceRoleClient();
  const logId = await insertWebhookDeliveryLog({
    organizationId: input.webhook.organizationId,
    direction: "inbound",
    webhookId: input.webhook.id,
    eventType: "inbound.received",
    schemaId: input.webhook.targetSchemaId,
    source: "inbound",
    requestPayload: input.payload,
    status: "pending",
  });

  const mappedFields = applyWebhookFieldMapping(
    input.payload,
    input.webhook.fieldMapping,
  );

  const capabilities = await loadInboundCapabilities(
    input.webhook.organizationId,
    input.webhook.permissionProfileId,
  );

  if (!capabilities) {
    const error = "Permission profile not found.";
    if (logId) {
      await updateWebhookDeliveryLog(logId, {
        status: "failed",
        inboundAction: "failed",
        mappedFields,
        error,
        responseStatus: 500,
        responseBody: JSON.stringify({ error }),
      });
    }
    return { ok: false, status: 500, error, logId };
  }

  const { schemas } = await loadPilotSchemas(service, input.webhook.organizationId);
  const schema = schemas.find((item) => item.id === input.webhook.targetSchemaId);
  if (!schema) {
    const error = "Target object not found.";
    if (logId) {
      await updateWebhookDeliveryLog(logId, {
        status: "failed",
        inboundAction: "failed",
        mappedFields,
        error,
        responseStatus: 404,
        responseBody: JSON.stringify({ error }),
      });
    }
    return { ok: false, status: 404, error, logId };
  }

  const actorUserId =
    (await resolveWorkspaceActorUserId(service, input.webhook.organizationId)) ?? "";

  if (!actorUserId) {
    const error = "No workspace actor available for inbound writes.";
    if (logId) {
      await updateWebhookDeliveryLog(logId, {
        status: "failed",
        inboundAction: "failed",
        mappedFields,
        error,
        responseStatus: 500,
        responseBody: JSON.stringify({ error }),
      });
    }
    return { ok: false, status: 500, error, logId };
  }

  const values = sanitizeRecordValues(
    schema.id,
    schema.fields,
    mappedFields,
    capabilities,
  );

  try {
    if (input.webhook.action === "create") {
      const created = await createPilotRecord(service, {
        organizationId: input.webhook.organizationId,
        userId: actorUserId,
        schema,
        values,
        webhookContext: { source: "inbound", actorUserId },
      });

      if (!created.ok) {
        throw new Error(created.error);
      }

      const body = { record_id: created.recordId, action: "created" as const };
      if (logId) {
        await updateWebhookDeliveryLog(logId, {
          status: "success",
          inboundAction: "created",
          mappedFields,
          recordId: created.recordId,
          responseStatus: 201,
          responseBody: JSON.stringify(body),
        });
      }

      return { ok: true, status: 201, body, logId: logId ?? "" };
    }

    const matchField = input.webhook.matchFieldApiName;
    if (!matchField) {
      throw new Error("Match field is not configured.");
    }

    const matchValue = resolveMatchFieldValue(
      input.payload,
      input.webhook.fieldMapping,
      matchField,
    );

    if (!matchValue) {
      throw new Error(`Could not resolve match field "${matchField}" from payload.`);
    }

    const existingId = await findRecordByMatchField({
      organizationId: input.webhook.organizationId,
      schemaId: schema.id,
      fieldApiName: matchField,
      value: matchValue,
    });

    if (input.webhook.action === "update") {
      if (!existingId) {
        throw new Error("No matching record found to update.");
      }

      const updated = await updatePilotRecord(service, {
        organizationId: input.webhook.organizationId,
        userId: actorUserId,
        schema,
        recordId: existingId,
        values,
        webhookContext: { source: "inbound", actorUserId },
      });

      if (!updated.ok) {
        throw new Error(updated.error);
      }

      const body = { record_id: existingId, action: "updated" as const };
      if (logId) {
        await updateWebhookDeliveryLog(logId, {
          status: "success",
          inboundAction: "updated",
          mappedFields,
          recordId: existingId,
          responseStatus: 200,
          responseBody: JSON.stringify(body),
        });
      }

      return { ok: true, status: 200, body, logId: logId ?? "" };
    }

    // upsert
    if (existingId) {
      const updated = await updatePilotRecord(service, {
        organizationId: input.webhook.organizationId,
        userId: actorUserId,
        schema,
        recordId: existingId,
        values,
        webhookContext: { source: "inbound", actorUserId },
      });

      if (!updated.ok) {
        throw new Error(updated.error);
      }

      const body = { record_id: existingId, action: "updated" as const };
      if (logId) {
        await updateWebhookDeliveryLog(logId, {
          status: "success",
          inboundAction: "updated",
          mappedFields,
          recordId: existingId,
          responseStatus: 200,
          responseBody: JSON.stringify(body),
        });
      }

      return { ok: true, status: 200, body, logId: logId ?? "" };
    }

    const created = await createPilotRecord(service, {
      organizationId: input.webhook.organizationId,
      userId: actorUserId,
      schema,
      values,
      webhookContext: { source: "inbound", actorUserId },
    });

    if (!created.ok) {
      throw new Error(created.error);
    }

    const body = { record_id: created.recordId, action: "created" as const };
    if (logId) {
      await updateWebhookDeliveryLog(logId, {
        status: "success",
        inboundAction: "created",
        mappedFields,
        recordId: created.recordId,
        responseStatus: 201,
        responseBody: JSON.stringify(body),
      });
    }

    return { ok: true, status: 201, body, logId: logId ?? "" };
  } catch (err) {
    const error = err instanceof Error ? err.message : "Inbound webhook failed.";
    if (logId) {
      await updateWebhookDeliveryLog(logId, {
        status: "failed",
        inboundAction: "failed",
        mappedFields,
        error,
        responseStatus: 400,
        responseBody: JSON.stringify({ error }),
      });
    }
    return { ok: false, status: 400, error, logId };
  }
}
