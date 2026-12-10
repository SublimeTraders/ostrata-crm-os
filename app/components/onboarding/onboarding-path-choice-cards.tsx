"use client";

import { ArrowRight } from "lucide-react";
import { useLocale } from "next-intl";
import * as React from "react";

import { clearBillingIntentAction } from "@/app/[locale]/pricing/clear-intent-action";
import {
  OnboardingCreateIcon,
  OnboardingJoinIcon,
} from "@/components/onboarding/onboarding-path-icons";
import type { AppLocale } from "@/i18n/config";
import { localizePathname } from "@/lib/i18n/marketing-slugs";

type OnboardingPathChoiceCardsProps = {
  choiceTitle: string;
  createTitle: string;
  createLead: string;
  createRuleLabel: string;
  createRuleTrial: string;
  createRulePaid: string;
  createCta: string;
  joinTitle: string;
  joinLead: string;
  joinRuleLabel: string;
  joinRule: string;
  joinCta: string;
};

const cardBase =
  "group relative flex h-full min-h-0 flex-col gap-[length:var(--space-6)] rounded-[length:var(--radius-md)] border bg-[var(--surface-1)] p-[length:var(--space-6)] text-left transition-[border-color,background-color] duration-[length:var(--dur-fast)] ease-[var(--ease-out-quart)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] motion-reduce:transition-none md:p-[length:var(--space-7)]";

/**
 * Full-document navigation via `<a href>` / `location.assign`.
 * Server Action + soft redirects were dropping the post-signup session so
 * /onboarding/create rendered the login page under that URL.
 */
export function OnboardingPathChoiceCards({
  choiceTitle,
  createTitle,
  createLead,
  createRuleLabel,
  createRuleTrial,
  createRulePaid,
  createCta,
  joinTitle,
  joinLead,
  joinRuleLabel,
  joinRule,
  joinCta,
}: OnboardingPathChoiceCardsProps) {
  const locale = useLocale() as AppLocale;
  const createHref = localizePathname("/onboarding/create", locale);
  const joinHref = localizePathname("/onboarding/join", locale);
  const [joinPending, setJoinPending] = React.useState(false);

  return (
    <div
      className="grid grid-cols-1 gap-[length:var(--space-4)] md:grid-cols-2 md:gap-[length:var(--space-5)]"
      role="group"
      aria-label={choiceTitle}
    >
      <a
        href={createHref}
        className={`${cardBase} border-[color-mix(in_oklch,var(--accent)_35%,var(--border-1))] hover:border-[color-mix(in_oklch,var(--accent)_55%,var(--border-1))] hover:bg-[color-mix(in_oklch,var(--accent)_5%,var(--surface-1))]`}
      >
        <span
          className="pointer-events-none absolute inset-y-0 left-0 w-[2px] rounded-l-[length:var(--radius-md)] bg-[var(--accent)]"
          aria-hidden
        />
        <span className="mx-auto flex size-16 items-center justify-center rounded-[length:var(--radius-md)] bg-[var(--accent-soft)] text-[var(--accent)]">
          <OnboardingCreateIcon className="size-10" />
        </span>
        <span className="flex flex-1 flex-col gap-[length:var(--space-4)]">
          <span className="flex flex-col gap-[length:var(--space-2)]">
            <span className="block text-[length:var(--text-xl)] font-semibold leading-[var(--lh-snug)] tracking-[var(--tracking-snug)] text-[var(--fg-1)]">
              {createTitle}
            </span>
            <span className="block max-w-[36ch] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
              {createLead}
            </span>
          </span>
          <span className="flex flex-col gap-[length:var(--space-2)] border-t border-[var(--border-1)] pt-[length:var(--space-4)]">
            <span className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-4)]">
              {createRuleLabel}
            </span>
            <span className="flex flex-col gap-[length:var(--space-1)] font-mono text-[length:var(--text-xs)] leading-[var(--lh-normal)] text-[var(--fg-2)]">
              <span className="text-[var(--accent)]">{createRuleTrial}</span>
              <span>{createRulePaid}</span>
            </span>
          </span>
        </span>
        <span className="mt-auto flex items-center gap-[length:var(--space-2)] text-[length:var(--text-sm)] font-medium text-[var(--accent)]">
          {createCta}
          <ArrowRight
            className="size-3.5 transition-transform duration-[length:var(--dur-fast)] ease-[var(--ease-out-quart)] group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0"
            strokeWidth={2}
            aria-hidden
          />
        </span>
      </a>

      <button
        type="button"
        disabled={joinPending}
        className={`${cardBase} w-full cursor-pointer border-[var(--border-1)] hover:border-[var(--border-2)] hover:bg-[var(--surface-2)] disabled:opacity-60`}
        onClick={() => {
          setJoinPending(true);
          void (async () => {
            try {
              await clearBillingIntentAction();
            } catch {
              /* still navigate */
            }
            window.location.assign(joinHref);
          })();
        }}
      >
        <span className="mx-auto flex size-16 items-center justify-center rounded-[length:var(--radius-md)] bg-[var(--surface-3)] text-[var(--fg-2)] transition-colors duration-[length:var(--dur-fast)] group-hover:bg-[var(--surface-4)] group-hover:text-[var(--fg-1)]">
          <OnboardingJoinIcon className="size-10" />
        </span>
        <span className="flex flex-1 flex-col gap-[length:var(--space-4)]">
          <span className="flex flex-col gap-[length:var(--space-2)]">
            <span className="block text-[length:var(--text-xl)] font-semibold leading-[var(--lh-snug)] tracking-[var(--tracking-snug)] text-[var(--fg-1)]">
              {joinTitle}
            </span>
            <span className="block max-w-[36ch] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
              {joinLead}
            </span>
          </span>
          <span className="flex flex-col gap-[length:var(--space-2)] border-t border-[var(--border-1)] pt-[length:var(--space-4)]">
            <span className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-4)]">
              {joinRuleLabel}
            </span>
            <span className="font-mono text-[length:var(--text-xs)] leading-[var(--lh-normal)] text-[var(--fg-2)]">
              {joinRule}
            </span>
          </span>
        </span>
        <span className="mt-auto flex items-center gap-[length:var(--space-2)] text-[length:var(--text-sm)] font-medium text-[var(--fg-2)] transition-colors duration-[length:var(--dur-fast)] group-hover:text-[var(--fg-1)]">
          {joinCta}
          <ArrowRight
            className="size-3.5 transition-transform duration-[length:var(--dur-fast)] ease-[var(--ease-out-quart)] group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0"
            strokeWidth={2}
            aria-hidden
          />
        </span>
      </button>
    </div>
  );
}
