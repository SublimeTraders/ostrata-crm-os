import { unstable_noStore } from "next/cache";

import { buildPilotRecordPermissions } from "@/lib/operations/member-record-permissions";
import type { PilotRecordPermissions } from "@/lib/operations/types";
import { createClient } from "@/lib/supabase/server";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { getMemberPermissionCapabilities } from "@/lib/workspace/member-permissions";
import type { PermissionCapabilities } from "@/lib/workspace/permission-profiles";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";
import { filterVisibleSchemas } from "@/lib/workspace/permission-resolution";
import { loadPilotSchemas } from "@/lib/workspace/pilot-records";

export type PilotAccessContext = {
  visibleSchemas: CustomObjectSchemaListItem[];
  allSchemas: CustomObjectSchemaListItem[];
  recordPermissions: PilotRecordPermissions;
  capabilities: PermissionCapabilities;
};

/** Latest member permissions and schema visibility (never cached across requests). */
export async function loadPilotAccessContext(): Promise<
  | { ok: true; context: PilotAccessContext }
  | { ok: false; error: string }
> {
  unstable_noStore();

  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();

  const capabilities = await getMemberPermissionCapabilities(
    supabase,
    membership.organizationId,
    membership.userId,
  );

  const { schemas, error } = await loadPilotSchemas(supabase, membership.organizationId);

  if (error) {
    return { ok: false, error };
  }

  const allSchemas = schemas ?? [];
  const guestStandardOnly =
    capabilities.record?.create === false &&
    capabilities.record?.update === false &&
    capabilities.record?.delete === false &&
    capabilities.setup?.access === false;
  const visibleSchemas = filterVisibleSchemas(allSchemas, capabilities, {
    guestStandardOnly,
  });

  return {
    ok: true,
    context: {
      visibleSchemas,
      allSchemas,
      recordPermissions: buildPilotRecordPermissions(capabilities, visibleSchemas),
      capabilities,
    },
  };
}
