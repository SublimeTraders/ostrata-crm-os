/** Server-only Google Pilot exports (API clients, connection status, tool executors). */

export { buildPilotGoogleConnectionContext } from "./connection-context";
export {
  isGoogleCalendarClearIntent,
  isGoogleCalendarModifyIntent,
  isGoogleCalendarScheduleMutationIntent,
} from "./calendar-intent";
export { tryPilotDriveTurn } from "./drive-turn";
export {
  buildPilotDriveListMeta,
  formatDriveListUserMessage,
  formatDriveSummaryUserMessage,
  resolveDriveToolQuery,
  isPlausibleDriveSearchQuery,
} from "./drive-search";
export {
  executeCreateGoogleCalendarEventTool,
  executeDeleteGoogleCalendarEventsTool,
  executeGetContactEmailHistoryTool,
  executeGetGmailMessageTool,
  executeListGmailMessagesTool,
  executeListGoogleCalendarEventsTool,
  executeReadGoogleDriveFileTool,
  executeSearchGoogleDriveTool,
  executeSendGmailMessageTool,
  executeUpdateGoogleCalendarEventsTool,
  resolveGmailSearchQuery,
} from "./execute-tools";
export {
  buildPilotGmailListMeta,
  formatGmailListContextForModel,
  formatGmailListUserMessage,
  isGmailInboxFollowUpIntent,
  isGmailInboxIntent,
  isGmailListIntent,
  isGmailReadContentIntent,
  resolveGmailListTimeRange,
  threadHasRecentGmailListContext,
} from "./gmail-inbox";
export { PILOT_GOOGLE_RULES } from "./rules";
export { PILOT_GOOGLE_TOOL_NAMES } from "./tool-names";
export type { PilotGoogleToolCallName } from "./tool-names";
