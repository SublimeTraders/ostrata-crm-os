"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { setMemberSeatAction } from "@/app/[locale]/dashboard/(configure)/members/actions";
import { useSubscribeProGate } from "@/components/billing/use-subscribe-pro-gate";
import { SYSTEM_PERMISSION_PROFILE_IDS } from "@/lib/workspace/permission-profiles";

export function MemberSeatSwitch({
  userId,
  hasSeat,
  availableSeats,
  disabled,
  isWorkspaceAdmin = true,
  monthlyAmountCents = 0,
  yearlyDiscountPercent,
  currency = "eur",
}: {
  userId: string;
  hasSeat: boolean;
  availableSeats: number;
  disabled?: boolean;
  isWorkspaceAdmin?: boolean;
  monthlyAmountCents?: number;
  yearlyDiscountPercent?: number;
  currency?: string;
}) {
  const t = useTranslations("configure.seats");
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();
  const [error, setError] = React.useState<string | null>(null);
  const { openGate, modal: proModal } = useSubscribeProGate({
    isWorkspaceAdmin,
    monthlyAmountCents,
    yearlyDiscountPercent,
    currency,
    returnPath: "/dashboard/members",
  });

  return (
    <div className="flex flex-col items-center gap-1">
      {proModal}
      <input
        type="checkbox"
        className="size-4 accent-[var(--accent)]"
        checked={hasSeat}
        disabled={disabled || pending}
        aria-label={t("seatToggle")}
        title={
          !hasSeat && availableSeats < 1 ? t("noSeatsAvailable") : t("seatToggle")
        }
        onChange={(event) => {
          const assign = event.target.checked;
          if (assign && availableSeats < 1) {
            event.preventDefault();
            openGate("fourth_member");
            return;
          }
          setError(null);
          startTransition(async () => {
            const result = await setMemberSeatAction({
              userId,
              assign,
              permissionProfileId: SYSTEM_PERMISSION_PROFILE_IDS.STANDARD_USER,
            });
            if (!result.ok) {
              if (result.error === "needs_pro" || result.error === "no_seats_available") {
                openGate("fourth_member");
                return;
              }
              setError(result.error);
              return;
            }
            router.refresh();
          });
        }}
      />
      {error ? (
        <span className="max-w-[8rem] text-center text-[length:var(--text-2xs)] text-[var(--danger)]">
          {error}
        </span>
      ) : null}
    </div>
  );
}
