"use client";

import {
  PLATFORM_FEEDBACK_STATUSES,
  type PlatformFeedbackStatus,
} from "@/lib/platform-feedback/types";
import {
  normalizePlatformFeedbackStatus,
  platformFeedbackStatusDataAttribute,
} from "@/lib/platform-feedback/status-styles";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

type PlatformFeedbackStatusBadgeProps = {
  status: PlatformFeedbackStatus | string;
  className?: string;
};

export function PlatformFeedbackStatusBadge({
  status,
  className,
}: PlatformFeedbackStatusBadgeProps) {
  const t = useTranslations("feedback.statuses");
  const normalized = normalizePlatformFeedbackStatus(status);

  return (
    <span
      className={cn("platform-feedback-status-badge", className)}
      data-feedback-status={platformFeedbackStatusDataAttribute(normalized)}
    >
      {t(normalized)}
    </span>
  );
}

// Keep export for type guards / tests that reference status list
export { PLATFORM_FEEDBACK_STATUSES };
