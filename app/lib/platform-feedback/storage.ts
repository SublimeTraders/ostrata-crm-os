import { PLATFORM_FEEDBACK_ATTACHMENTS_BUCKET } from "@/lib/platform-feedback/types";

function sanitizeFeedbackFileName(name: string): string {
  const trimmed = name.trim().replace(/\s+/g, " ");
  const clean = trimmed.replace(/[^a-zA-Z0-9._ -]/g, "_");
  return clean || "file";
}

export { PLATFORM_FEEDBACK_ATTACHMENTS_BUCKET };

export function buildPlatformFeedbackImageStoragePath(input: {
  organizationId: string;
  ticketId: string;
  fileName: string;
}): string {
  const safeName = sanitizeFeedbackFileName(input.fileName);
  return `org/${input.organizationId}/platform-feedback/${input.ticketId}-${safeName}`;
}
