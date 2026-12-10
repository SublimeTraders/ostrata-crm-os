import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";

export type PilotActor = {
  membership: Awaited<ReturnType<typeof requireWorkspaceMembership>>;
  user: { id: string };
  service: ReturnType<typeof createServiceRoleClient>;
};

export async function requirePilotActor(): Promise<PilotActor | null> {
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || user.id !== membership.userId) {
    return null;
  }

  return { membership, user, service: createServiceRoleClient() };
}
