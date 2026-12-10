import { modifyLiveView } from "@/lib/live-views/live-view-service";
import type { ModifyLiveViewInput } from "@/lib/live-views/schemas";
import type { AppLocale } from "@/i18n/config";

export type ModifyLiveViewToolResult =
  | { ok: true; viewId: string; htmlVersion: number; message: string }
  | { ok: false; error: string };

export async function executeModifyLiveViewTool(
  input: ModifyLiveViewInput,
  options: {
    organizationId: string;
    userId: string;
    pilotModel: string | null;
    liveViewModel?: string | null;
    liveViewModelMode?: string | null;
    locale?: AppLocale;
  },
): Promise<ModifyLiveViewToolResult> {
  return modifyLiveView({
    viewId: input.view_id,
    changeRequest: input.change_request,
    regenerateFromPrompt: input.regenerate_from_prompt,
    organizationId: options.organizationId,
    userId: options.userId,
    pilotModel: options.pilotModel,
    liveViewModel: options.liveViewModel ?? null,
    liveViewModelMode: options.liveViewModelMode ?? null,
    locale: options.locale,
  });
}
