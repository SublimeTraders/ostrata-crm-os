import { getTranslations } from "next-intl/server";

import { GuestOperationsLockActions } from "@/components/operations/guest-operations-lock-actions";
import { getFreeSeatPoolSize } from "@/lib/billing/platform-billing-plan";

type GuestOperationsLockBannerProps = {
  canClaimSeat?: boolean;
  canPurchaseSeats?: boolean;
  canStartSubscription?: boolean;
  trialEnded?: boolean;
  seatsLapsed?: boolean;
};

export async function GuestOperationsLockBanner({
  canClaimSeat = false,
  canPurchaseSeats = false,
  canStartSubscription = false,
  trialEnded = false,
  seatsLapsed = false,
}: GuestOperationsLockBannerProps) {
  const [t, freeSeatPoolSize] = await Promise.all([
    getTranslations("configure.seats"),
    getFreeSeatPoolSize(),
  ]);

  const title = canClaimSeat
    ? t("operationsLockedClaimTitle")
    : trialEnded
      ? t("operationsLockedTrialEndedTitle")
      : canPurchaseSeats && seatsLapsed
        ? t("operationsLockedSeatsLapsedTitle")
        : canPurchaseSeats
          ? t("operationsLockedBuyTitle")
          : canStartSubscription
            ? t("operationsLockedOwnerTitle")
            : t("operationsLockedTitle");

  const body = canClaimSeat
    ? t("operationsLockedClaimBody")
    : trialEnded
      ? t("operationsLockedTrialEndedBody", { count: freeSeatPoolSize })
      : canPurchaseSeats && seatsLapsed
        ? t("operationsLockedSeatsLapsedBody", { count: freeSeatPoolSize })
        : canPurchaseSeats
          ? t("operationsLockedBuyBody")
          : canStartSubscription
            ? t("operationsLockedOwnerBody", { count: freeSeatPoolSize })
            : t("operationsLockedBody");

  return (
    <div
      className="pointer-events-auto absolute inset-0 z-50 flex items-center justify-center bg-[color-mix(in_oklch,var(--surface-1)_82%,transparent)] p-[length:var(--space-6)] backdrop-blur-[2px]"
      role="alertdialog"
      aria-labelledby="guest-ops-lock-title"
      aria-describedby="guest-ops-lock-body"
    >
      <div className="max-w-md rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-6)] shadow-[var(--shadow-2)]">
        <h2
          id="guest-ops-lock-title"
          className="text-[length:var(--text-md)] font-semibold text-[var(--fg-1)]"
        >
          {title}
        </h2>
        <p
          id="guest-ops-lock-body"
          className="mt-[length:var(--space-3)] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-3)]"
        >
          {body}
        </p>
        <GuestOperationsLockActions
          canClaimSeat={canClaimSeat}
          canPurchaseSeats={canPurchaseSeats}
          canStartSubscription={canStartSubscription}
          trialEnded={trialEnded}
          seatsLapsed={seatsLapsed}
        />
      </div>
    </div>
  );
}
