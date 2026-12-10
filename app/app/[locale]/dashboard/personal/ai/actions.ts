"use server";

import { revalidatePath } from "next/cache";

import {
  loadMemberAiPreferences,
  upsertMemberAiPreferences,
} from "@/lib/ai/user-context/member-ai-preferences";
import type { MemberAiPreferences } from "@/lib/ai/user-context/build-user-context";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";

const PERSONAL_AI_PATH = "/dashboard/personal/ai";

export async function getPersonalAiPreferencesAction(): Promise<MemberAiPreferences | null> {
  const membership = await requireWorkspaceMembership();
  return loadMemberAiPreferences({
    organizationId: membership.organizationId,
    userId: membership.userId,
  });
}

export async function savePersonalAiPreferencesAction(
  preferences: MemberAiPreferences,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const membership = await requireWorkspaceMembership();
  if (membership.role === "guest") {
    return { ok: false, error: "Guests cannot customize AI preferences." };
  }
  const result = await upsertMemberAiPreferences({
    organizationId: membership.organizationId,
    userId: membership.userId,
    preferences,
  });
  if (result.ok) {
    revalidatePath(PERSONAL_AI_PATH);
  }
  return result;
}

export async function resetPersonalAiPreferencesAction(): Promise<
  { ok: true } | { ok: false; error: string }
> {
  return savePersonalAiPreferencesAction({
    jobRole: null,
    addressAs: null,
    tone: null,
    preferredReplyLanguage: "auto",
    extraContext: null,
    proactiveEnabled: false,
  });
}
