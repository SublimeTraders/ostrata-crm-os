import { createLiveView } from "@/lib/live-views/live-view-service";
import type { CreateLiveViewInput } from "@/lib/live-views/schemas";
import type { AppLocale } from "@/i18n/config";
import type { PilotLiveViewLinkMeta } from "@/lib/operations/types";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

export type LiveViewToolResult =
  | { ok: true; meta: PilotLiveViewLinkMeta; message: string; viewId: string }
  | { ok: false; error: string };

export async function executeCreateLiveViewTool(
  schemas: CustomObjectSchemaListItem[],
  input: CreateLiveViewInput,
  options: {
    userMessage: string;
    organizationId: string;
    userId: string;
    pilotModel: string | null;
    liveViewModel?: string | null;
    liveViewModelMode?: string | null;
    sourceThreadId?: string | null;
    locale?: AppLocale;
  },
): Promise<LiveViewToolResult> {
  return createLiveView({
    schemas,
    toolInput: input,
    userMessage: options.userMessage,
    organizationId: options.organizationId,
    userId: options.userId,
    pilotModel: options.pilotModel,
    liveViewModel: options.liveViewModel ?? null,
    liveViewModelMode: options.liveViewModelMode ?? null,
    sourceThreadId: options.sourceThreadId ?? null,
    locale: options.locale,
  });
}
