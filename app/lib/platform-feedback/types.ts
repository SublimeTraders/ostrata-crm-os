export const PLATFORM_FEEDBACK_IMAGE_MAX_BYTES = 2 * 1024 * 1024;

export const PLATFORM_FEEDBACK_ATTACHMENTS_BUCKET = "record-attachments";

export const PLATFORM_FEEDBACK_TYPES = [
  "bug_report",
  "feature_request",
  "other",
] as const;

export type PlatformFeedbackType = (typeof PLATFORM_FEEDBACK_TYPES)[number];

export const PLATFORM_FEEDBACK_PRIORITIES = [
  "minor",
  "medium",
  "major",
  "blocker",
] as const;

export type PlatformFeedbackPriority = (typeof PLATFORM_FEEDBACK_PRIORITIES)[number];

export const PLATFORM_FEEDBACK_STATUSES = [
  "new",
  "taken_into_account",
  "working",
  "cancelled",
  "closed",
] as const;

export type PlatformFeedbackStatus = (typeof PLATFORM_FEEDBACK_STATUSES)[number];

/** Statuses still visible to the submitter under Open requests. */
export const PLATFORM_FEEDBACK_USER_OPEN_STATUSES = [
  "new",
  "taken_into_account",
  "working",
] as const;

export type PlatformFeedbackUserOpenStatus =
  (typeof PLATFORM_FEEDBACK_USER_OPEN_STATUSES)[number];

export function isTerminalPlatformFeedbackStatus(status: PlatformFeedbackStatus): boolean {
  return status === "closed" || status === "cancelled";
}

export const PLATFORM_FEEDBACK_TYPE_LABELS: Record<PlatformFeedbackType, string> = {
  bug_report: "Bug report",
  feature_request: "Feature request",
  other: "Other",
};

export const PLATFORM_FEEDBACK_PRIORITY_LABELS: Record<PlatformFeedbackPriority, string> = {
  minor: "Minor",
  medium: "Medium",
  major: "Major",
  blocker: "Blocker",
};

export const PLATFORM_FEEDBACK_STATUS_LABELS: Record<PlatformFeedbackStatus, string> = {
  new: "New",
  taken_into_account: "Taken into account",
  working: "Working",
  cancelled: "Cancelled",
  closed: "Closed",
};

export type PlatformFeedbackUserTicketSummary = {
  id: string;
  issueCode: string;
  subject: string;
  descriptionSnippet: string;
  type: PlatformFeedbackType;
  priority: PlatformFeedbackPriority | null;
  status: PlatformFeedbackStatus;
  createdAt: string;
};

export type PlatformFeedbackTicketRow = {
  id: string;
  issueCode: string;
  organizationId: string;
  organizationName: string;
  workspaceSlug: string;
  submittedByUserId: string;
  submittedByUserName: string | null;
  submittedByFirstName: string | null;
  submittedByLastName: string | null;
  submittedByEmail: string | null;
  type: PlatformFeedbackType;
  priority: PlatformFeedbackPriority | null;
  subject: string;
  description: string;
  imageStoragePath: string | null;
  imageMimeType: string | null;
  imageFileName: string | null;
  imageViewUrl: string | null;
  status: PlatformFeedbackStatus;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export function isPlatformFeedbackType(value: string): value is PlatformFeedbackType {
  return (PLATFORM_FEEDBACK_TYPES as readonly string[]).includes(value);
}

export function isPlatformFeedbackPriority(value: string): value is PlatformFeedbackPriority {
  return (PLATFORM_FEEDBACK_PRIORITIES as readonly string[]).includes(value);
}

export function isPlatformFeedbackStatus(value: string): value is PlatformFeedbackStatus {
  return (PLATFORM_FEEDBACK_STATUSES as readonly string[]).includes(value);
}

export function formatPlatformFeedbackDescriptionSnippet(
  description: string,
  maxLength = 140,
): string {
  const normalized = description.replace(/\s+/g, " ").trim();
  if (!normalized) return "";
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength - 1).trimEnd()}…`;
}

export function formatSubmitterName(ticket: Pick<
  PlatformFeedbackTicketRow,
  "submittedByFirstName" | "submittedByLastName" | "submittedByUserName" | "submittedByEmail"
>): string {
  const full = [ticket.submittedByFirstName, ticket.submittedByLastName]
    .filter(Boolean)
    .join(" ")
    .trim();
  if (full) return full;
  if (ticket.submittedByUserName?.trim()) return ticket.submittedByUserName.trim();
  if (ticket.submittedByEmail?.trim()) return ticket.submittedByEmail.trim();
  return "Unknown user";
}
