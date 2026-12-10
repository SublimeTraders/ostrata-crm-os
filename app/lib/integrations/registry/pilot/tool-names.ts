/** Recorded in PilotMessage.toolCalls after registry tool execution. */
export const PILOT_REGISTRY_TOOL_NAMES = {
  enrichCompany: "registry_enrich",
  searchCompanies: "registry_search",
  listDirigeants: "registry_dirigeants",
  importContacts: "registry_import_contacts",
  queryBodacc: "registry_bodacc",
  approveChanges: "registry_approve",
  dismissChanges: "registry_dismiss",
} as const;

export type PilotRegistryToolCallName =
  (typeof PILOT_REGISTRY_TOOL_NAMES)[keyof typeof PILOT_REGISTRY_TOOL_NAMES];
