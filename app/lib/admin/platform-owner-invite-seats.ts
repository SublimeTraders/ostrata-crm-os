import { resolveSeatExpiry } from "@/lib/workspace/seats";

export type PlatformOwnerInviteSeatExpiryMode = "never" | "30_days" | "date";

export type NormalizedInviteSeatAllocation = {
  seatCount: number;
  seatExpiryMode: PlatformOwnerInviteSeatExpiryMode;
  /** ISO string when mode is date; null otherwise. */
  seatExpiresAt: string | null;
};

export type InviteSeatAllocationError =
  | "invalid_seat_count"
  | "invalid_seat_expiry"
  | "invalid_seat_date";

const DEFAULT_SEAT_COUNT = 1;
const DEFAULT_SEAT_EXPIRY_MODE: PlatformOwnerInviteSeatExpiryMode = "30_days";

export function isPlatformOwnerInviteSeatExpiryMode(
  value: unknown,
): value is PlatformOwnerInviteSeatExpiryMode {
  return value === "never" || value === "30_days" || value === "date";
}

/**
 * Validate seat fields for a new platform owner invite.
 * Defaults: 1 seat, 30 days. Date mode requires a future datetime.
 */
export function normalizeInviteSeatAllocation(input: {
  seatCount?: number | null;
  seatExpiryMode?: string | null;
  seatExpiresAt?: string | null;
  now?: Date;
}):
  | { ok: true; value: NormalizedInviteSeatAllocation }
  | { ok: false; error: InviteSeatAllocationError } {
  const seatCount =
    input.seatCount == null ? DEFAULT_SEAT_COUNT : Number(input.seatCount);
  if (!Number.isInteger(seatCount) || seatCount < 1 || seatCount > 500) {
    return { ok: false, error: "invalid_seat_count" };
  }

  const modeRaw = input.seatExpiryMode ?? DEFAULT_SEAT_EXPIRY_MODE;
  if (!isPlatformOwnerInviteSeatExpiryMode(modeRaw)) {
    return { ok: false, error: "invalid_seat_expiry" };
  }

  if (modeRaw === "never" || modeRaw === "30_days") {
    return {
      ok: true,
      value: {
        seatCount,
        seatExpiryMode: modeRaw,
        seatExpiresAt: null,
      },
    };
  }

  const rawDate = input.seatExpiresAt?.trim() ?? "";
  if (!rawDate) {
    return { ok: false, error: "invalid_seat_date" };
  }
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) {
    return { ok: false, error: "invalid_seat_date" };
  }
  const now = input.now ?? new Date();
  if (parsed.getTime() <= now.getTime()) {
    return { ok: false, error: "invalid_seat_date" };
  }

  return {
    ok: true,
    value: {
      seatCount,
      seatExpiryMode: "date",
      seatExpiresAt: parsed.toISOString(),
    },
  };
}

/** Resolve organization_seats.expires_at when the invite is accepted. */
export function resolveInviteSeatExpiresAtAtAccept(
  mode: PlatformOwnerInviteSeatExpiryMode,
  seatExpiresAt: string | null,
): Date | null {
  if (mode === "never") {
    return null;
  }
  if (mode === "30_days") {
    return resolveSeatExpiry("30_days");
  }
  if (seatExpiresAt) {
    const parsed = new Date(seatExpiresAt);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  // Fallback if date missing: 30 days from accept.
  return resolveSeatExpiry("30_days");
}

export function formatInviteSeatExpiryLabel(
  mode: PlatformOwnerInviteSeatExpiryMode,
  seatExpiresAt: string | null,
): string {
  if (mode === "never") {
    return "Never";
  }
  if (mode === "30_days") {
    return "30 days";
  }
  if (!seatExpiresAt) {
    return "Date";
  }
  const date = new Date(seatExpiresAt);
  if (Number.isNaN(date.getTime())) {
    return "Date";
  }
  return date.toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}
