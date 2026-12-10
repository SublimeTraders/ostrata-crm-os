import type { User } from "@supabase/supabase-js";

import type { createServiceRoleClient } from "@/lib/supabase/service-role";

type ServiceClient = ReturnType<typeof createServiceRoleClient>;

/** Resolves auth user ids to emails via one Postgres query (falls back to admin API). */
export async function resolveAuthUserEmails(
  service: ServiceClient,
  userIds: string[],
): Promise<Map<string, string>> {
  const uniqueIds = [...new Set(userIds.filter(Boolean))];
  const emailByUserId = new Map<string, string>();
  if (uniqueIds.length === 0) {
    return emailByUserId;
  }

  const { data, error } = await service.rpc("admin_auth_user_emails", {
    p_user_ids: uniqueIds,
  });

  if (!error && data) {
    for (const row of data as { user_id: string; email: string | null }[]) {
      if (row.email) {
        emailByUserId.set(row.user_id, row.email);
      }
    }
    return emailByUserId;
  }

  if (error) {
    console.warn("[auth-users] admin_auth_user_emails rpc failed, falling back", error.message);
  }

  await Promise.all(
    uniqueIds.map(async (userId) => {
      const { data: userData, error: userError } = await service.auth.admin.getUserById(userId);
      if (!userError && userData.user?.email) {
        emailByUserId.set(userId, userData.user.email);
      }
    }),
  );

  return emailByUserId;
}

export async function listAllAuthUsers(service: ServiceClient): Promise<User[]> {
  const users: User[] = [];
  let page = 1;
  for (;;) {
    const { data, error } = await service.auth.admin.listUsers({
      page,
      perPage: 200,
    });
    if (error) {
      throw error;
    }
    const batch = data.users ?? [];
    users.push(...batch);
    if (batch.length < 200) {
      break;
    }
    page += 1;
  }
  return users;
}

export async function findAuthUserByEmail(
  service: ServiceClient,
  email: string,
): Promise<User | null> {
  const target = email.trim().toLowerCase();
  let page = 1;
  for (;;) {
    const { data, error } = await service.auth.admin.listUsers({
      page,
      perPage: 200,
    });
    if (error) {
      throw error;
    }
    const batch = data.users ?? [];
    const match = batch.find((u) => (u.email ?? "").toLowerCase() === target);
    if (match) {
      return match;
    }
    if (batch.length < 200) {
      return null;
    }
    page += 1;
  }
}
