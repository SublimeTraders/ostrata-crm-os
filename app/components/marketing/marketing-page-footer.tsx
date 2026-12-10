"use client";

import { useTranslations } from "next-intl";

import { MarketingSignupAction } from "@/components/marketing/marketing-signup-action";
import { cn } from "@/lib/utils";

type MarketingPageFooterProps = {
  signupEnabled?: boolean;
  className?: string;
};

export function MarketingPageFooter({ signupEnabled = false, className }: MarketingPageFooterProps) {
  const t = useTranslations("marketing.shell");

  return (
    <div className={cn("marketing-page-footer", className)} role="contentinfo">
      <p className="marketing-page-footer-text">{t("footerCta")}</p>
      <div className="marketing-page-footer-actions">
        <MarketingSignupAction signupEnabled={signupEnabled} variant="footer" />
      </div>
    </div>
  );
}
