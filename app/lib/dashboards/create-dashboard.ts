import type { SupabaseClient } from "@supabase/supabase-js";

import { createEmptyPageLayout } from "@/lib/dashboards/page-layouts-db";
import {
  DASHBOARDS_OBJECT_API_NAME,
  PAGE_LAYOUT_ID_FIELD,
  type PageLayout,
} from "@/lib/dashboards/types";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { createPilotRecord } from "@/lib/workspace/pilot-records";

export async function createDashboardWithLayout(input: {
  client: SupabaseClient;
  orgId: string;
  userId: string;
  schemas: CustomObjectSchemaListItem[];
  title?: string;
}): Promise<
  | { ok: true; recordId: string; layoutId: string; layout: PageLayout }
  | { ok: false; error: string }
> {
  const schema = input.schemas.find(
    (item) => item.apiName === DASHBOARDS_OBJECT_API_NAME,
  );
  if (!schema) {
    return {
      ok: false,
      error: `Dashboards object schema (${DASHBOARDS_OBJECT_API_NAME}) not found`,
    };
  }

  const title = (input.title?.trim() || "Untitled").slice(0, 200);
  const layoutResult = await createEmptyPageLayout(
    input.client,
    input.orgId,
    title,
  );
  if (!layoutResult.ok) {
    return layoutResult;
  }

  const recordResult = await createPilotRecord(input.client, {
    organizationId: input.orgId,
    userId: input.userId,
    schema,
    values: {
      name: title,
      position: "0",
      [PAGE_LAYOUT_ID_FIELD]: layoutResult.layout.id,
    },
  });

  if (!recordResult.ok) {
    await input.client
      .from("page_layouts")
      .update({
        deleted_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", layoutResult.layout.id)
      .eq("organization_id", input.orgId);
    return { ok: false, error: recordResult.error };
  }

  return {
    ok: true,
    recordId: recordResult.recordId,
    layoutId: layoutResult.layout.id,
    layout: layoutResult.layout,
  };
}
