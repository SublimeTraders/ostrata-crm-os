"use client";

import { useTranslations } from "next-intl";

import { useRequestAccess } from "@/components/landing/request-access-context";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

type MarketingSignupActionProps = {
  signupEnabled: boolean;
  variant: "hero" | "footer";
};

export function MarketingSignupAction({ signupEnabled, variant }: MarketingSignupActionProps) {
  const t = useTranslations(variant === "hero" ? "marketing.hero" : "marketing.shell");
  const { openRequestAccess } = useRequestAccess();

  if (signupEnabled) {
    return (
      <Link
        href="/plans"
        className={
          variant === "hero"
            ? "marketing-hero-btn marketing-hero-btn--primary"
            : "marketing-footer-btn"
        }
      >
        {t("getStarted")}
      </Link>
    );
  }

  return (
    <button
      type="button"
      className={cn(
        variant === "hero" ? "marketing-hero-btn marketing-hero-btn--primary" : "marketing-footer-btn",
      )}
      onClick={() => openRequestAccess()}
    >
      {t("requestAccess")}
    </button>
  );
}
