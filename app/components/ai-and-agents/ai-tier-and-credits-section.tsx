"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";

import {
  confirmAiCreditTopupAction,
  getAiWalletSummaryAction,
} from "@/app/[locale]/dashboard/(configure)/ai-and-agents/topup-actions";
import { AiCreditTopupModal } from "@/components/billing/ai-credit-topup-modal";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AI_QUALITY_PRESETS,
  PILOT_TASK_TIERS,
  PRESET_LANGUAGE_POOLS,
  type AiQualityPreset,
  type PilotTaskTier,
} from "@/lib/ai/quality-presets";
import { cn } from "@/lib/utils";

type ActionResult = { ok: true } | { ok: false; error: string };

export type AiWalletSummaryProps = {
  available: boolean;
  allowanceMicrocents: number;
  purchasedMicrocents: number;
  purchasedSpentMicrocents: number;
  /** Entitled monthly allowance for this org (0 on Free). */
  monthlyAllowanceCents: number;
  monthlyAllowanceEntitled: boolean;
  platformMonthlyAllowanceCents: number;
};

type Props = {
  /** null = inherit platform default. */
  initialPreset: AiQualityPreset | null;
  platformDefault: AiQualityPreset;
  /** Platform lock — selector read-only, "Managed by OSTRATA". */
  locked: boolean;
  wallet: AiWalletSummaryProps;
  savePresetAction: (preset: string | null) => Promise<ActionResult>;
};

const INHERIT = "inherit";

/** "anthropic/claude-sonnet-5" → "Claude Sonnet 5". */
function formatModelSlug(slug: string): string {
  const bare = slug.split("/").pop() ?? slug;
  return bare
    .split("-")
    .map((part) =>
      /^v?\d/.test(part) ? part : part.charAt(0).toUpperCase() + part.slice(1),
    )
    .join(" ");
}

function formatEurFromMicrocents(microcents: number, locale: string): string {
  return new Intl.NumberFormat(locale === "fr" ? "fr-FR" : "en-IE", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(microcents / 1_000_000);
}

/**
 * Setup → AI & Agents: model tier selector (with explicit platform-default
 * inherit option + per-tier model list) and the credit tracker (allowance
 * progress bar, purchased balance, top-up modal). Only rendered when the AI
 * Gateway is enabled — the page omits it entirely otherwise.
 */
export function AiTierAndCreditsSection({
  initialPreset,
  platformDefault,
  locked,
  wallet,
  savePresetAction,
}: Props) {
  return (
    <div className="space-y-[length:var(--space-4)]">
      <CreditsCard wallet={wallet} />
      <TierCard
        initialPreset={initialPreset}
        platformDefault={platformDefault}
        locked={locked}
        savePresetAction={savePresetAction}
      />
    </div>
  );
}

function TierCard({
  initialPreset,
  platformDefault,
  locked,
  savePresetAction,
}: {
  initialPreset: AiQualityPreset | null;
  platformDefault: AiQualityPreset;
  locked: boolean;
  savePresetAction: (preset: string | null) => Promise<ActionResult>;
}) {
  const t = useTranslations("configure.pages.aiAndAgents.console.tier");
  const [selected, setSelected] = React.useState<string>(initialPreset ?? INHERIT);
  const [pending, setPending] = React.useState(false);
  const [status, setStatus] = React.useState<"idle" | "saved" | "error">("idle");
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const presetName = (preset: AiQualityPreset) =>
    t(
      preset === "cheapest"
        ? "optionCheapest"
        : preset === "best"
          ? "optionBest"
          : "optionBalanced",
    );

  const effectivePreset: AiQualityPreset =
    selected === INHERIT ? platformDefault : (selected as AiQualityPreset);

  const onChange = async (value: string) => {
    const previous = selected;
    setSelected(value);
    setPending(true);
    setStatus("idle");
    const result = await savePresetAction(value === INHERIT ? null : value);
    setPending(false);
    if (result.ok) {
      setStatus("saved");
    } else {
      setSelected(previous);
      setStatus("error");
      setErrorMessage(result.error);
    }
  };

  return (
    <section className="space-y-[length:var(--space-4)] rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-5)]">
      <div>
        <h2 className="text-[length:var(--text-base)] font-semibold text-[var(--fg-1)]">
          {t("title")}
        </h2>
        <p className="mt-1 max-w-[68ch] text-[length:var(--text-sm)] text-[var(--fg-3)]">
          {t("description")}
        </p>
      </div>

      <div className="max-w-sm space-y-1.5">
        <label
          htmlFor="ai-tier-select"
          className="text-[length:var(--text-sm)] font-medium text-[var(--fg-2)]"
        >
          {t("selectorLabel")}
        </label>
        <Select value={selected} onValueChange={onChange} disabled={locked || pending}>
          <SelectTrigger id="ai-tier-select" aria-label={t("selectorLabel")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={INHERIT}>
              {t("optionInherit", { name: presetName(platformDefault) })}
            </SelectItem>
            {AI_QUALITY_PRESETS.map((preset) => (
              <SelectItem key={preset} value={preset}>
                {presetName(preset)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {locked ? (
          <p className="text-[length:var(--text-xs)] text-[var(--fg-3)]">{t("lockedNote")}</p>
        ) : null}
        {status === "saved" ? (
          <p className="text-[length:var(--text-xs)] text-[var(--accent)]" role="status">
            {t("saved")}
          </p>
        ) : null}
        {status === "error" ? (
          <p className="text-[length:var(--text-xs)] text-destructive" role="alert">
            {errorMessage ?? t("saveFailed")}
          </p>
        ) : null}
      </div>

      <div className="space-y-2">
        <h3 className="text-[length:var(--text-sm)] font-medium text-[var(--fg-2)]">
          {t("modelsTitle", { tier: presetName(effectivePreset) })}
        </h3>
        <div className="grid gap-3 sm:grid-cols-3">
          {PILOT_TASK_TIERS.map((taskTier) => (
            <ModelPoolCell
              key={taskTier}
              taskTier={taskTier}
              slugs={PRESET_LANGUAGE_POOLS[effectivePreset][taskTier]}
            />
          ))}
        </div>
        <p className="text-[length:var(--text-xs)] text-[var(--fg-4)]">{t("modelsHint")}</p>
      </div>
    </section>
  );
}

function ModelPoolCell({
  taskTier,
  slugs,
}: {
  taskTier: PilotTaskTier;
  slugs: readonly string[];
}) {
  const t = useTranslations("configure.pages.aiAndAgents.console.tier");
  return (
    <div className="rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] p-3">
      <p className="text-[length:var(--text-xs)] font-medium uppercase tracking-wide text-[var(--fg-3)]">
        {t(
          taskTier === "simple"
            ? "taskSimple"
            : taskTier === "complex"
              ? "taskComplex"
              : "taskStandard",
        )}
      </p>
      <ul className="mt-2 space-y-1 text-[length:var(--text-sm)] text-[var(--fg-2)]">
        {slugs.map((slug, index) => (
          <li key={slug} className="flex items-baseline gap-2">
            <span className={index === 0 ? "font-medium text-[var(--fg-1)]" : undefined}>
              {formatModelSlug(slug)}
            </span>
            {index === 0 ? (
              <span className="rounded-full bg-[color-mix(in_oklch,var(--accent)_14%,transparent)] px-1.5 py-0.5 text-[length:var(--text-2xs)] font-medium text-[var(--accent)]">
                {t("primaryBadge")}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

function CreditMeter({
  label,
  valueLabel,
  valueClassName,
  percentUsed,
  caption,
}: {
  label: string;
  valueLabel: string;
  valueClassName?: string;
  /** Fill grows left to right as credits are consumed. 100 means the bucket is used up. */
  percentUsed: number;
  caption?: string;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-3 text-[length:var(--text-sm)]">
        <span className="text-[var(--fg-3)]">{label}</span>
        <span className={cn("font-medium text-[var(--fg-1)]", valueClassName)}>{valueLabel}</span>
      </div>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percentUsed}
        aria-label={label}
        className="h-2 overflow-hidden rounded-full bg-[var(--surface-3)]"
      >
        <div
          className="h-full rounded-full bg-[var(--accent)] transition-[width]"
          style={{ width: `${percentUsed}%` }}
        />
      </div>
      {caption ? (
        <p className="text-[length:var(--text-xs)] text-[var(--fg-4)]">{caption}</p>
      ) : null}
    </div>
  );
}

function CreditsCard({ wallet }: { wallet: AiWalletSummaryProps }) {
  const t = useTranslations("configure.pages.aiAndAgents.console.credits");
  const locale = useLocale();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [snapshot, setSnapshot] = React.useState(wallet);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [topupPending, setTopupPending] = React.useState(
    () => searchParams.get("topup") === "success",
  );
  const purchasedAtStart = React.useRef(wallet.purchasedMicrocents);

  // After Stripe redirects back with ?topup=success&session_id=cs_…, confirm
  // the session ourselves (localhost never receives the webhook) and refresh
  // the wallet. The RPC is unique on session id, so a later webhook is a no-op.
  const sessionId = searchParams.get("session_id");
  React.useEffect(() => {
    if (!topupPending) return;
    let cancelled = false;
    let attempts = 0;

    const applySnapshot = (
      summary: {
        allowanceMicrocents: number;
        purchasedMicrocents: number;
        purchasedSpentMicrocents: number;
        monthlyAllowanceCents: number;
        monthlyAllowanceEntitled: boolean;
        platformMonthlyAllowanceCents: number;
      },
    ) => {
      setSnapshot((prev) => ({
        ...prev,
        available: true,
        allowanceMicrocents: summary.allowanceMicrocents,
        purchasedMicrocents: summary.purchasedMicrocents,
        purchasedSpentMicrocents: summary.purchasedSpentMicrocents,
        monthlyAllowanceCents: summary.monthlyAllowanceCents,
        monthlyAllowanceEntitled: summary.monthlyAllowanceEntitled,
        platformMonthlyAllowanceCents: summary.platformMonthlyAllowanceCents,
      }));
    };

    const poll = async () => {
      attempts += 1;
      if (sessionId) {
        const confirmed = await confirmAiCreditTopupAction(sessionId);
        if (cancelled) return;
        if (confirmed.ok && confirmed.credited) {
          const result = await getAiWalletSummaryAction();
          if (cancelled) return;
          if (result.ok) applySnapshot(result);
          setTopupPending(false);
          router.refresh();
          return;
        }
      }
      const result = await getAiWalletSummaryAction();
      if (cancelled) return;
      if (result.ok) {
        applySnapshot(result);
        if (result.purchasedMicrocents > purchasedAtStart.current) {
          setTopupPending(false);
          router.refresh();
          return;
        }
      }
      if (attempts < 10) {
        window.setTimeout(poll, 3000);
      } else {
        setTopupPending(false);
      }
    };
    void poll();
    return () => {
      cancelled = true;
    };
  }, [topupPending, router, sessionId]);

  if (!snapshot.available) {
    return (
      <section className="rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-5)]">
        <h2 className="text-[length:var(--text-base)] font-semibold text-[var(--fg-1)]">
          {t("title")}
        </h2>
        <p className="mt-1 text-[length:var(--text-sm)] text-[var(--fg-3)]">{t("unavailable")}</p>
      </section>
    );
  }

  const entitledToMonthly = snapshot.monthlyAllowanceEntitled;
  const totalAllowanceMicrocents = snapshot.monthlyAllowanceCents * 10_000;
  const remainingAllowance = Math.max(0, snapshot.allowanceMicrocents);
  const usedAllowance = Math.max(0, totalAllowanceMicrocents - remainingAllowance);
  const allowanceUsedPercent =
    totalAllowanceMicrocents > 0
      ? Math.min(100, Math.round((usedAllowance / totalAllowanceMicrocents) * 100))
      : 0;

  const purchased = snapshot.purchasedMicrocents;
  const purchasedRemaining = Math.max(0, purchased);
  const purchasedSpent = Math.max(0, snapshot.purchasedSpentMicrocents);
  const purchasedPool = purchasedRemaining + purchasedSpent;
  const purchasedUsedPercent =
    purchased < 0
      ? 100
      : purchasedPool > 0
        ? Math.min(100, Math.round((purchasedSpent / purchasedPool) * 100))
        : 0;

  const platformMonthlyLabel = formatEurFromMicrocents(
    snapshot.platformMonthlyAllowanceCents * 10_000,
    locale,
  );

  return (
    <section className="space-y-[length:var(--space-4)] rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-5)]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[length:var(--text-base)] font-semibold text-[var(--fg-1)]">
            {t("title")}
          </h2>
          <p className="mt-1 max-w-[68ch] text-[length:var(--text-sm)] text-[var(--fg-3)]">
            {entitledToMonthly
              ? t("description")
              : t("descriptionFree", { amount: platformMonthlyLabel })}
          </p>
        </div>
        <Button type="button" size="sm" onClick={() => setModalOpen(true)}>
          {t("topupButton")}
        </Button>
      </div>

      <div className="grid items-start gap-x-[length:var(--space-8)] gap-y-[length:var(--space-4)] sm:grid-cols-2">
        <CreditMeter
          label={t("allowanceLabel")}
          valueLabel={
            entitledToMonthly
              ? t("allowanceRemaining", {
                  remaining: formatEurFromMicrocents(remainingAllowance, locale),
                  total: formatEurFromMicrocents(totalAllowanceMicrocents, locale),
                })
              : t("allowanceNoneFree")
          }
          percentUsed={entitledToMonthly ? allowanceUsedPercent : 0}
          caption={
            entitledToMonthly
              ? t("allowanceUsed", {
                  used: formatEurFromMicrocents(usedAllowance, locale),
                  percent: allowanceUsedPercent,
                })
              : t("allowanceNoneFreeCaption", { amount: platformMonthlyLabel })
          }
        />

        <CreditMeter
          label={entitledToMonthly ? t("purchasedLabel") : t("playCreditsLabel")}
          valueLabel={
            purchased < 0
              ? t("purchasedDebt", {
                  amount: formatEurFromMicrocents(Math.abs(purchased), locale),
                })
              : purchasedPool > 0
                ? t("purchasedRemaining", {
                    remaining: formatEurFromMicrocents(purchasedRemaining, locale),
                    total: formatEurFromMicrocents(purchasedPool, locale),
                  })
                : t("purchasedNone")
          }
          valueClassName={purchased < 0 ? "text-destructive" : undefined}
          percentUsed={purchasedUsedPercent}
          caption={
            purchasedSpent > 0
              ? t("purchasedUsed", {
                  used: formatEurFromMicrocents(purchasedSpent, locale),
                })
              : !entitledToMonthly
                ? t("playCreditsCaption")
                : undefined
          }
        />
      </div>

      {topupPending ? (
        <p className="text-[length:var(--text-xs)] text-[var(--fg-3)]" role="status">
          {t("topupProcessing")}
        </p>
      ) : null}

      <AiCreditTopupModal open={modalOpen} onClose={() => setModalOpen(false)} />
    </section>
  );
}
