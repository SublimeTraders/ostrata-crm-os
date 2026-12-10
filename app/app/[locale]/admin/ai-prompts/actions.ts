"use server";

import { revalidatePath } from "next/cache";

import { assertPlatformAdminAction } from "@/lib/admin/require-platform-admin";
import {
  PLATFORM_AI_PROMPT_SECTION_KEYS,
  revertPlatformAiPromptSection,
  savePlatformAiPromptSection,
  type PlatformAiPromptSectionKey,
} from "@/lib/ai/platform-ai-prompts";
import { createClient } from "@/lib/supabase/server";

function isSectionKey(value: string): value is PlatformAiPromptSectionKey {
  return (PLATFORM_AI_PROMPT_SECTION_KEYS as readonly string[]).includes(value);
}

export async function savePlatformAiPromptSectionAction(input: {
  key: string;
  content: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  await assertPlatformAdminAction("aiPrompts");
  if (!isSectionKey(input.key)) {
    return { ok: false, error: "Invalid section." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "Not signed in." };
  }

  const result = await savePlatformAiPromptSection({
    key: input.key,
    content: input.content,
    userId: user.id,
  });
  if (result.ok) {
    revalidatePath("/admin/ai-prompts");
  }
  return result;
}

export async function revertPlatformAiPromptSectionAction(
  key: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  await assertPlatformAdminAction("aiPrompts");
  if (!isSectionKey(key)) {
    return { ok: false, error: "Invalid section." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "Not signed in." };
  }

  const result = await revertPlatformAiPromptSection(key, user.id);
  if (result.ok) {
    revalidatePath("/admin/ai-prompts");
  }
  return result;
}
