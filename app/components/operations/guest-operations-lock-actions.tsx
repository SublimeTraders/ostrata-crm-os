"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { claimOwnSeatAction } from "@/app/[locale]/dashboard/claim-seat-action";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

export type GuestOperationsLockActionsProps = {
  canClaimSeat: boolean;
  canPurchaseSeats: boolean;
  canStartSubscription: boolean;
  trialEnded: boolean;
  seatsLapsed: boolean;
};

export function GuestOperationsLockActions({
  canClaimSeat,
  canPurchaseSeats,
  canStartSubscription,
  trialEnded,
  seatsLapsed,
}: GuestOperationsLockActionsProps) {
  const t = useTranslations("configure.seats");
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();
  const [error, setError] = React.useState<string | null>(null);

  if (canClaimSeat) {
    return (
      <div className="mt-[length:var(--space-5)] flex flex-col gap-[length:var(--space-3)]">
        <Button
          type="button"
          disabled={pending}
          onClick={() => {
            setError(null);
            startTransition(async () => {
              const result = await claimOwnSeatAction();
              if (!result.ok) {
                setError(
                  result.error === "no_seats_available"
                    ? t("noSeatsAvailable")
                    : t("claimSeatError"),
                );
                return;
              }
              router.refresh();
            });
          }}
        >
          {pending ? t("claimingSeat") : t("claimSeatCta")}
        </Button>
        {error ? (
          <p className="text-[length:var(--text-xs)] text-[var(--danger)]">{error}</p>
        ) : null}
      </div>
    );
  }

  if (trialEnded) {
    return (
      <div className="mt-[length:var(--space-5)] flex flex-wrap gap-[length:var(--space-3)]">
        <Button asChild>
          <Link href="/dashboard/billing">{t("operationsLockedTrialEndedCta")}</Link>
        </Button>
      </div>
    );
  }

  if (canPurchaseSeats) {
    return (
      <div className="mt-[length:var(--space-5)] flex flex-wrap gap-[length:var(--space-3)]">
        {canStartSubscription || seatsLapsed ? (
          <Button asChild>
            <Link href="/dashboard/billing">
              {seatsLapsed
                ? t("operationsLockedSeatsLapsedCta")
                : t("operationsLockedOwnerCta")}
            </Link>
          </Button>
        ) : null}
        <Button asChild variant={canStartSubscription || seatsLapsed ? "outline" : "default"}>
          <Link href="/dashboard/billing">{t("buySeatsCta")}</Link>
        </Button>
      </div>
    );
  }

  return null;
}
