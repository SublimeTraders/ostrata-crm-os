import { detectPilotCrudOperation, isWriteIntent } from "@/lib/ai/pilot-crud-intent";
import { isSlashCommand } from "@/lib/operations/parse-slash";
import type { PilotChatThread } from "@/lib/operations/types";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import {
  isGoogleCalendarScheduleMutationIntent,
} from "@/lib/integrations/google/pilot/calendar-intent";
import { isGmailInboxIntent } from "@/lib/integrations/google/pilot/gmail-inbox";
import { isDriveSearchIntent } from "@/lib/integrations/google/pilot/drive-search";

/** Skip workspace retrieval for pure writes, slash commands, and single-source commands. */
export function shouldRetrieveWorkspaceContext(input: {
  userText: string;
  thread: Pick<PilotChatThread, "messages" | "createDraft">;
  schemas: CustomObjectSchemaListItem[];
}): boolean {
  const trimmed = input.userText.trim();
  if (!trimmed) {
    return false;
  }

  if (isSlashCommand(trimmed) || input.thread.createDraft) {
    return false;
  }

  if (isWriteIntent(trimmed, input.schemas)) {
    return false;
  }

  if (detectPilotCrudOperation(trimmed, input.schemas)) {
    return false;
  }

  if (isGoogleCalendarScheduleMutationIntent(trimmed)) {
    return false;
  }

  if (isGmailInboxIntent(trimmed, input.thread) && !/\b(?:about|for|from)\s+\S/i.test(trimmed)) {
    return false;
  }

  if (isExplicitDriveBrowseCommand(trimmed)) {
    return false;
  }

  return true;
}

export function isExplicitDriveBrowseCommand(text: string): boolean {
  const n = text.trim().toLowerCase();
  if (!isDriveSearchIntent(text)) {
    return false;
  }
  return (
    /^(can you )?(read|open|browse|check|show|list|access|see)( my)?( google)? drive/.test(n) ||
    /^(what(?:'s| is) in )(my )?(google )?drive/.test(n) ||
    /^drive$/.test(n)
  );
}
