"use client";

import { CheckCircle2 } from "lucide-react";
import { useLocale } from "next-intl";
import { useEffect, useState } from "react";

import type { AppLocale } from "@/i18n/config";
import { POST_AUTH_ONBOARDING_PATH } from "@/lib/auth/post-auth-routing";
import { localizePathname } from "@/lib/i18n/marketing-slugs";
import { cn } from "@/lib/utils";

const REDIRECT_DELAY_MS = 2000;

export function RegisterVerifiedSuccess({
  redirectTo = POST_AUTH_ONBOARDING_PATH,
}: {
  redirectTo?: "/onboarding" | "/dashboard/operations";
}) {
  const locale = useLocale() as AppLocale;
  const [visible, setVisible] = useState(false);
  const [redirecting, setRedirecting] = useState(false);

  useEffect(() => {
    const showFrame = window.requestAnimationFrame(() => setVisible(true));
    const redirectTimeout = window.setTimeout(() => {
      setRedirecting(true);
      // Hard navigation so the URL bar updates and auth cookies from verify
      // are fully committed before onboarding (soft replace left /register/verified).
      window.location.assign(localizePathname(redirectTo, locale));
    }, REDIRECT_DELAY_MS);

    return () => {
      window.cancelAnimationFrame(showFrame);
      window.clearTimeout(redirectTimeout);
    };
  }, [redirectTo, locale]);

  return (
    <div
      className="flex flex-col gap-[length:var(--space-6)] px-[length:var(--space-4)] py-[length:var(--space-10)] text-center"
      role="status"
      aria-live="polite"
      aria-busy={redirecting}
    >
      <div
        className={cn(
          "mx-auto flex size-20 items-center justify-center rounded-full bg-[color-mix(in_oklch,var(--success)_14%,transparent)] transition-[transform,opacity] duration-500 ease-[var(--ease-out-quart)] motion-reduce:transition-none",
          visible ? "scale-100 opacity-100" : "scale-[0.55] opacity-0",
        )}
      >
        <CheckCircle2
          className="size-[3.25rem] text-[var(--success)]"
          strokeWidth={1.75}
          aria-hidden
        />
      </div>

      <div className="flex flex-col gap-[length:var(--space-2)]">
        <h2 className="text-[length:var(--text-xl)] font-semibold leading-[var(--lh-snug)] tracking-[var(--tracking-snug)] text-foreground">
          Email verified
        </h2>
        <p className="text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-muted-foreground">
          {redirecting
            ? "Opening workspace setup…"
            : "Taking you to workspace setup…"}
        </p>
      </div>
    </div>
  );
}
