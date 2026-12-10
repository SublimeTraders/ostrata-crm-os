import type { SupabaseClient } from "@supabase/supabase-js";

export type ShareableWorkspaceMemberRow = {
  userId: string;
  displayName: string;
  email: string | null;
};

function displayNameFromMemberRow(row: {
  first_name: string | null;
  last_name: string | null;
  username: string | null;
}): string {
  const full = [row.first_name, row.last_name].filter(Boolean).join(" ").trim();
  if (full) {
    return full;
  }
  if (row.username) {
    return row.username;
  }
  return "User";
}

/** Active workspace members (excludes one user), with display name + email. Batched queries. */
export async function listActiveWorkspaceMembersForSharing(
  service: SupabaseClient,
  organizationId: string,
  excludeUserId: string,
): Promise<ShareableWorkspaceMemberRow[]> {
  const { data: members, error } = await service
    .from("organization_members")
    .select("user_id, first_name, last_name, username")
    .eq("organization_id", organizationId)
    .neq("user_id", excludeUserId)
    .neq("role", "guest");

  if (error || !members?.length) {
    if (error) {
      console.error("[shareable-members] organization_members", error);
    }
    return [];
  }

  const userIds = members.map((row) => row.user_id);

  const { data: profiles, error: profilesError } = await service
    .from("profiles")
    .select("user_id, status")
    .in("user_id", userIds);

  if (profilesError) {
    console.error("[shareable-members] profiles", profilesError);
  }

  const inactiveIds = new Set(
    (profiles ?? []).filter((p) => p.status === "inactive").map((p) => p.user_id),
  );

  const activeMembers = members.filter((row) => !inactiveIds.has(row.user_id));
  const activeIds = activeMembers.map((row) => row.user_id);

  const emailEntries = await Promise.all(
    activeIds.map(async (userId) => {
      const { data } = await service.auth.admin.getUserById(userId);
      return [userId, data.user?.email ?? null] as const;
    }),
  );
  const emailByUserId = new Map(emailEntries);

  return activeMembers
    .map((row) => ({
      userId: row.user_id,
      displayName: displayNameFromMemberRow(row),
      email: emailByUserId.get(row.user_id) ?? null,
    }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName));
}
