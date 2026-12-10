import type { ReactNode } from "react";

import { GuestOperationsLockBanner } from "@/components/operations/guest-operations-lock";
import { SeatRequiredGate } from "@/components/workspace/seat-required-gate";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";
import { resolveSeatAccessGate } from "@/lib/workspace/seat-access-gate";

export const dynamic = "force-dynamic";

/** Gate Live Views / Standard Views / Dashboards until the member has a seat. */
export default async function DashboardViewsLayout({
  children,
}: {
  children: ReactNode;
}) {
  const membership = await requireWorkspaceMembership();
  const seatGate = await resolveSeatAccessGate(membership);

  return (
    <SeatRequiredGate
      locked={seatGate.locked}
      lockBanner={
        <GuestOperationsLockBanner
          canClaimSeat={seatGate.canClaimSeat}
          canPurchaseSeats={seatGate.canPurchaseSeats}
          canStartSubscription={seatGate.canStartSubscription}
          trialEnded={seatGate.trialEnded}
          seatsLapsed={seatGate.seatsLapsed}
        />
      }
    >
      {children}
    </SeatRequiredGate>
  );
}
