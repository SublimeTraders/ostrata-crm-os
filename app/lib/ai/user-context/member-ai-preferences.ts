import { createClient } from "@/lib/supabase/server";
import type { MemberAiPreferences } from "@/lib/ai/user-context/build-user-context";

export async function loadMemberAiPreferences(input: {
  organizationId: string;
  userId: string;
}): Promise<MemberAiPreferences | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("member_ai_preferences")
      .select(
        "job_role, address_as, tone, preferred_reply_language, extra_context, proactive_enabled",
      )
      .eq("organization_id", input.organizationId)
      .eq("user_id", input.userId)
      .maybeSingle();

    if (error || !data) {
      return null;
    }

    return {
      jobRole: data.job_role ?? null,
      addressAs: data.address_as ?? null,
      tone: data.tone ?? null,
      preferredReplyLanguage: data.preferred_reply_language ?? "auto",
      extraContext: data.extra_context ?? null,
      proactiveEnabled: Boolean(data.proactive_enabled),
    };
  } catch {
    // Table may not exist until migration applied
    return null;
  }
}

export async function upsertMemberAiPreferences(input: {
  organizationId: string;
  userId: string;
  preferences: MemberAiPreferences;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const supabase = await createClient();
  const { error } = await supabase.from("member_ai_preferences").upsert(
    {
      organization_id: input.organizationId,
      user_id: input.userId,
      job_role: input.preferences.jobRole,
      address_as: input.preferences.addressAs,
      tone: input.preferences.tone,
      preferred_reply_language: input.preferences.preferredReplyLanguage ?? "auto",
      extra_context: input.preferences.extraContext?.slice(0, 1000) ?? null,
      proactive_enabled: input.preferences.proactiveEnabled ?? false,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "organization_id,user_id" },
  );

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}
