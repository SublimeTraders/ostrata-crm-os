import {
  isPlatformFeedbackStatus,
  type PlatformFeedbackStatus,
} from "@/lib/platform-feedback/types";

const PLATFORM_FEEDBACK_STATUS_CLASS: Record<PlatformFeedbackStatus, string> = {
  new: "platform-feedback-status--new",
  taken_into_account: "platform-feedback-status--taken-into-account",
  working: "platform-feedback-status--working",
  cancelled: "platform-feedback-status--cancelled",
  closed: "platform-feedback-status--closed",
};

/** Maps legacy/other values to a supported admin status for display. */
export function normalizePlatformFeedbackStatus(status: string): PlatformFeedbackStatus {
  if (isPlatformFeedbackStatus(status)) {
    return status;
  }
  return "taken_into_account";
}

export function platformFeedbackStatusClassName(status: PlatformFeedbackStatus | string): string {
  const normalized = normalizePlatformFeedbackStatus(status);
  return PLATFORM_FEEDBACK_STATUS_CLASS[normalized];
}

export function platformFeedbackStatusDataAttribute(
  status: PlatformFeedbackStatus | string,
): PlatformFeedbackStatus {
  return normalizePlatformFeedbackStatus(status);
}
