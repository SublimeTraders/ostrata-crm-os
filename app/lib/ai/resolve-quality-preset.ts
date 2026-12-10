import {
  AI_QUALITY_PRESET_DEFAULT,
  isAiQualityPreset,
  type AiQualityPreset,
} from "@/lib/ai/quality-presets";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

const PLATFORM_SETTINGS_ROW_ID = 1;

/** Platform-wide default preset (singleton row; missing row → Balanced). */
export async function getPlatformAiQualityPreset(): Promise<AiQualityPreset> {
  try {
    const service = createServiceRoleClient();
    const { data, error } = await service
      .from("platform_settings")
      .select("ai_quality_preset")
      .eq("id", PLATFORM_SETTINGS_ROW_ID)
      .maybeSingle();

    if (error) {
      console.error("[quality-preset] read platform preset", error);
      return AI_QUALITY_PRESET_DEFAULT;
    }
    return isAiQualityPreset(data?.ai_quality_preset)
      ? data.ai_quality_preset
      : AI_QUALITY_PRESET_DEFAULT;
  } catch (err) {
    console.error("[quality-preset] read platform preset", err);
    return AI_QUALITY_PRESET_DEFAULT;
  }
}

export type OrganizationPresetResolution = {
  preset: AiQualityPreset;
  /** "override" = org-level preset; "platform" = inherited default. */
  source: "override" | "platform";
};

/**
 * Effective preset for an org: org override when set, else platform default.
 * Pass `orgPresetValue` when the caller already loaded the org row to save a
 * query (undefined = not loaded; null/"" = inherit).
 */
export async function resolveOrganizationAiQualityPreset(
  organizationId: string,
  orgPresetValue?: string | null,
): Promise<OrganizationPresetResolution> {
  let overrideValue: string | null | undefined = orgPresetValue;

  if (overrideValue === undefined) {
    try {
      const service = createServiceRoleClient();
      const { data, error } = await service
        .from("organizations")
        .select("ai_quality_preset")
        .eq("id", organizationId)
        .maybeSingle();
      if (error) {
        console.error("[quality-preset] read org preset", error);
      }
      overrideValue = data?.ai_quality_preset ?? null;
    } catch (err) {
      console.error("[quality-preset] read org preset", err);
      overrideValue = null;
    }
  }

  if (isAiQualityPreset(overrideValue ?? "")) {
    return { preset: overrideValue as AiQualityPreset, source: "override" };
  }

  return { preset: await getPlatformAiQualityPreset(), source: "platform" };
}
