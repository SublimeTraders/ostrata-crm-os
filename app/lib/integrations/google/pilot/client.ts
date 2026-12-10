/** Client-safe Google Pilot exports (no OAuth, Supabase service role, or next/headers). */

export {
  formatGmailListContextForModel,
  formatGmailListUserMessage,
  isGmailInboxFollowUpIntent,
  isGmailInboxIntent,
  isGmailListIntent,
  isGmailReadContentIntent,
  threadHasRecentGmailListContext,
} from "./gmail-inbox";

export {
  extractDriveQueryFromMessage,
  formatDriveListContextForModel,
  formatDriveListUserMessage,
  isDriveSearchFollowUpIntent,
  isDriveSearchIntent,
  isPlausibleDriveSearchQuery,
  resolveDriveToolQuery,
  threadHasRecentDriveListContext,
} from "./drive-search";

export { PILOT_GOOGLE_RULES } from "./rules";
export { PILOT_GOOGLE_TOOL_NAMES } from "./tool-names";
export type { PilotGoogleToolCallName } from "./tool-names";
