import { createServiceRoleClient } from "@/lib/supabase/service-role";

const SYSTEM_AUTHOR = "system";

export function collectAuthorIds(...values: Array<string | null | undefined>): string[] {
  const ids = new Set<string>();
  for (const value of values) {
    if (!value || value === SYSTEM_AUTHOR) {
      continue;
    }
    ids.add(value);
  }
  return [...ids];
}

/** Resolves auth user ids to emails for Setup attribution labels. */
export async function resolveAuthorEmails(
  userIds: string[],
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (userIds.length === 0) {
    return map;
  }

  try {
    const service = createServiceRoleClient();
    await Promise.all(
      userIds.map(async (userId) => {
        const { data, error } = await service.auth.admin.getUserById(userId);
        if (!error && data.user?.email) {
          map.set(userId, data.user.email);
        }
      }),
    );
  } catch (error) {
    console.error("[workspace] resolveAuthorEmails", error);
  }

  return map;
}

export function formatAuthorLabel(
  authorId: string | null | undefined,
  emailByUserId: Map<string, string>,
  options?: { isSystem?: boolean },
): string {
  if (options?.isSystem || authorId === SYSTEM_AUTHOR) {
    return "System";
  }

  if (!authorId) {
    return "Unknown user";
  }

  return emailByUserId.get(authorId) ?? "Unknown user";
}
