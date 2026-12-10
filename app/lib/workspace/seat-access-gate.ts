/**
 * Ostrata CRM OS stub — seat / subscription lock screens are disabled.
 */
import {
  isWorkspaceAdminRole,
  type WorkspaceMembership,
} from "@/lib/workspace/membership";

export { isSeatGateExemptPath } from "@/lib/workspace/seat-access-paths";

export type SeatAccessGate = {
  locked: boolean;
  /** Owner/admin — can claim a free seat or buy more. */
  isWorkspaceAdmin: boolean;
  availableSeats: number;
  /** Admin + at least one unused active seat. */
  canClaimSeat: boolean;
  /** Admin + no free seats — send to Billing / trial. */
  canPurchaseSeats: boolean;
  /** Never subscribed or lapsed plan — trial picker is relevant. */
  canStartSubscription: boolean;
  trialEnded: boolean;
  /** Seat pool existed but every seat is past expiry. */
  seatsLapsed: boolean;
};

export async function resolveSeatAccessGate(
  membership: Pick<WorkspaceMembership, "organizationId" | "userId" | "role">,
): Promise<SeatAccessGate> {
  return {
    locked: false,
    isWorkspaceAdmin: isWorkspaceAdminRole(membership.role),
    availableSeats: 0,
    canClaimSeat: false,
    canPurchaseSeats: false,
    canStartSubscription: false,
    trialEnded: false,
    seatsLapsed: false,
  };
}
