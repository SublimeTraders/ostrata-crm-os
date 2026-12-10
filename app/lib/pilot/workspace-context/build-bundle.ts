import {
  extractWorkspaceEntities,
  primarySearchPhrase,
} from "@/lib/pilot/workspace-context/entity-extract";
import { formatWorkspaceContextForPrompt } from "@/lib/pilot/workspace-context/format-context-prompt";
import {
  retrieveCalendarContext,
  retrieveCrmContext,
  retrieveDriveContext,
  retrieveGmailContext,
} from "@/lib/pilot/workspace-context/retrieve-sources";
import { shouldRetrieveWorkspaceContext } from "@/lib/pilot/workspace-context/should-retrieve";
import type { WorkspaceContextBundle } from "@/lib/pilot/workspace-context/types";
import type { PilotChatThread } from "@/lib/operations/types";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

export async function buildWorkspaceContextBundle(input: {
  organizationId: string;
  userId: string;
  userText: string;
  thread: Pick<PilotChatThread, "messages" | "createDraft">;
  schemas: CustomObjectSchemaListItem[];
  googleDriveConnected: boolean;
}): Promise<WorkspaceContextBundle | null> {
  if (
    !shouldRetrieveWorkspaceContext({
      userText: input.userText,
      thread: input.thread,
      schemas: input.schemas,
    })
  ) {
    return null;
  }

  const started = Date.now();
  const entities = extractWorkspaceEntities(input.userText, input.schemas);
  const searchQuery = primarySearchPhrase(entities);

  const [crm, drive, calendar, gmail] = await Promise.all([
    retrieveCrmContext({
      organizationId: input.organizationId,
      userText: input.userText,
      entities,
      schemas: input.schemas,
    }),
    retrieveDriveContext({
      organizationId: input.organizationId,
      entities,
      driveConnected: input.googleDriveConnected,
    }),
    retrieveCalendarContext({
      organizationId: input.organizationId,
      userId: input.userId,
      entities,
    }),
    retrieveGmailContext({
      organizationId: input.organizationId,
      userId: input.userId,
      entities,
    }),
  ]);

  const bundle: WorkspaceContextBundle = {
    entities,
    searchQuery,
    crm,
    drive,
    calendar,
    gmail,
    retrievalMs: Date.now() - started,
  };

  return bundle;
}

export function workspaceContextPromptFromBundle(
  bundle: WorkspaceContextBundle | null | undefined,
): string {
  if (!bundle) {
    return "";
  }
  return formatWorkspaceContextForPrompt(bundle);
}

export { shouldRetrieveWorkspaceContext, isExplicitDriveBrowseCommand } from "./should-retrieve";
