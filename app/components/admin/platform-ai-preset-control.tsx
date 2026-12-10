"use client";

import * as React from "react";

import { updatePlatformAiQualityPreset } from "@/app/[locale]/admin/organization-actions";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AI_QUALITY_PRESETS,
  getAiQualityPresetLabel,
  type AiQualityPreset,
} from "@/lib/ai/quality-presets";

const PRESET_DESCRIPTIONS: Record<AiQualityPreset, string> = {
  cheapest: "Auto-routes to the cheapest capable models for each task.",
  balanced: "Auto-routes for the best cost ↔ quality tradeoff.",
  best: "Auto-routes to frontier / best models only.",
};

/** Platform-wide default AI quality preset — inherited by all workspaces
 *  without an override. Also drives platform-scoped AI (blog, SEO). */
export function PlatformAiPresetControl({
  value,
  gatewayEnabled,
}: {
  value: AiQualityPreset;
  gatewayEnabled: boolean;
}) {
  const [pending, startTransition] = React.useTransition();

  return (
    <div className="flex flex-wrap items-center gap-[length:var(--space-3)]">
      <div className="flex flex-col gap-[length:var(--space-1)]">
        <label
          htmlFor="platform-ai-preset"
          className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
        >
          Default AI quality preset
        </label>
        <Select
          value={value}
          disabled={pending}
          onValueChange={(next) => {
            if (next === value) return;
            startTransition(async () => {
              await updatePlatformAiQualityPreset(next);
            });
          }}
        >
          <SelectTrigger
            id="platform-ai-preset"
            size="sm"
            className="w-[200px] border-[var(--border-1)] focus-visible:border-[var(--accent)]"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper">
            {AI_QUALITY_PRESETS.map((preset) => (
              <SelectItem key={preset} value={preset}>
                {getAiQualityPresetLabel(preset)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <p className="max-w-md text-[length:var(--text-xs)] text-[var(--fg-3)]">
        {PRESET_DESCRIPTIONS[value]} Workspaces inherit this unless they have an
        override. Blog and platform AI always use this preset.
        {!gatewayEnabled
          ? " AI Gateway is off — presets take effect once AI_GATEWAY_ENABLED is set."
          : ""}
      </p>
    </div>
  );
}
