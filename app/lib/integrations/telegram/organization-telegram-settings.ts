import { createServiceRoleClient } from "@/lib/supabase/service-role";

export type OrganizationTelegramSettings = {
  enabled: boolean;
  enabledBy: string | null;
  enabledAt: string | null;
};

export async function getOrganizationTelegramSettings(
  organizationId: string,
): Promise<OrganizationTelegramSettings> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from("organization_telegram_settings")
    .select("enabled, enabled_by, enabled_at")
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (error) {
    console.error("[telegram-settings] get", error);
    return { enabled: false, enabledBy: null, enabledAt: null };
  }

  if (!data) {
    return { enabled: false, enabledBy: null, enabledAt: null };
  }

  return {
    enabled: Boolean(data.enabled),
    enabledBy: data.enabled_by,
    enabledAt: data.enabled_at,
  };
}

export async function setOrganizationTelegramEnabled(input: {
  organizationId: string;
  enabled: boolean;
  enabledBy: string;
}): Promise<void> {
  const supabase = createServiceRoleClient();
  const now = new Date().toISOString();
  const { error } = await supabase.from("organization_telegram_settings").upsert(
    {
      organization_id: input.organizationId,
      enabled: input.enabled,
      enabled_by: input.enabled ? input.enabledBy : null,
      enabled_at: input.enabled ? now : null,
      updated_at: now,
    },
    { onConflict: "organization_id" },
  );

  if (error) {
    throw new Error(error.message);
  }
}

export async function countActiveTelegramLinks(organizationId: string): Promise<number> {
  const supabase = createServiceRoleClient();
  const { count, error } = await supabase
    .from("user_telegram_links")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", organizationId)
    .eq("status", "active");

  if (error) {
    console.error("[telegram-links] count", error);
    return 0;
  }

  return count ?? 0;
}

export type TelegramLinkedMember = {
  id: string;
  userId: string;
  email: string | null;
  displayName: string;
  telegramUsername: string | null;
  telegramUserId: string;
  linkedAt: string;
  lastMessageAt: string | null;
};

export async function listTelegramLinkedMembers(
  organizationId: string,
): Promise<TelegramLinkedMember[]> {
  const supabase = createServiceRoleClient();
  const { data: links, error } = await supabase
    .from("user_telegram_links")
    .select(
      "id, user_id, telegram_user_id, telegram_username, linked_at, last_message_at",
    )
    .eq("organization_id", organizationId)
    .eq("status", "active")
    .order("linked_at", { ascending: false });

  if (error || !links?.length) {
    if (error) console.error("[telegram-links] list members", error);
    return [];
  }

  const userIds = links.map((row) => row.user_id);
  const { data: members } = await supabase
    .from("organization_members")
    .select("user_id, first_name, last_name, username")
    .eq("organization_id", organizationId)
    .in("user_id", userIds);

  const memberByUserId = new Map((members ?? []).map((row) => [row.user_id, row]));

  const emails = await Promise.all(
    userIds.map(async (userId) => {
      const { data } = await supabase.auth.admin.getUserById(userId);
      return { userId, email: data.user?.email ?? null };
    }),
  );
  const emailByUserId = new Map(emails.map((entry) => [entry.userId, entry.email]));

  return links.map((link) => {
    const member = memberByUserId.get(link.user_id);
    const fullName = [member?.first_name, member?.last_name].filter(Boolean).join(" ").trim();
    const displayName = fullName || member?.username || "Member";
    return {
      id: link.id,
      userId: link.user_id,
      email: emailByUserId.get(link.user_id) ?? null,
      displayName,
      telegramUsername: link.telegram_username,
      telegramUserId: String(link.telegram_user_id),
      linkedAt: link.linked_at,
      lastMessageAt: link.last_message_at,
    };
  });
}
