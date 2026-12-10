import type { AppLocale } from "@/i18n/config";
import { executeSearchGoogleDriveTool } from "@/lib/integrations/google/pilot/execute-tools";
import {
  buildPilotDriveListMeta,
  formatDriveListUserMessage,
  formatDriveSummaryUserMessage,
  isDriveSearchIntent,
  isDriveSummarizeIntent,
  isGenericDriveBrowseMessage,
  pilotDriveNotConnected,
  pilotDriveSearchError,
} from "@/lib/integrations/google/pilot/drive-search";
import { PILOT_GOOGLE_TOOL_NAMES } from "@/lib/integrations/google/pilot/tool-names";
import type { PilotHandlerResult } from "@/lib/operations/pilot-message-handler";
import type { PilotChatThread, PilotToolCall } from "@/lib/operations/types";

function tool(name: string): PilotToolCall {
  return { name, status: "done" };
}

/**
 * Deterministic Drive browse only (no topic). Keyword searches are left to the
 * LLM via search_google_drive and its query parameter.
 */
export async function tryPilotDriveTurn(input: {
  organizationId: string;
  userText: string;
  thread: Pick<PilotChatThread, "messages">;
  googleDriveConnected: boolean;
  locale?: AppLocale;
}): Promise<PilotHandlerResult | null> {
  const trimmed = input.userText.trim();
  if (!trimmed || !isDriveSearchIntent(trimmed, input.thread)) {
    return null;
  }

  if (!isGenericDriveBrowseMessage(trimmed)) {
    return null;
  }

  const locale = input.locale ?? "en";

  if (!input.googleDriveConnected) {
    return {
      content: pilotDriveNotConnected(locale),
      toolCalls: [tool(PILOT_GOOGLE_TOOL_NAMES.driveSearch)],
      createDraft: null,
    };
  }

  const query = undefined;
  const result = await executeSearchGoogleDriveTool({
    organizationId: input.organizationId,
    query,
  });

  if ("error" in result) {
    return {
      content: result.error ?? pilotDriveSearchError(locale),
      toolCalls: [tool(PILOT_GOOGLE_TOOL_NAMES.driveSearch)],
      createDraft: null,
    };
  }

  const meta = buildPilotDriveListMeta({
    files: result.files.map((file) => ({
      id: file.id,
      name: file.name,
      mimeType: file.mimeType,
      modifiedTime: file.modifiedTime,
      webViewLink: file.link,
      excerpt: file.excerpt,
      isFolder: file.is_folder ?? false,
    })),
    query,
  });

  return {
    content: isDriveSummarizeIntent(trimmed)
      ? formatDriveSummaryUserMessage(meta, locale)
      : formatDriveListUserMessage(meta, locale),
    toolCalls: [tool(PILOT_GOOGLE_TOOL_NAMES.driveSearch)],
    meta,
    createDraft: null,
  };
}
