"use client";

/**
 * Ostrata CRM OS stub — SubscribeProModal is dropped; openGate is a no-op.
 */
import * as React from "react";

import type { ProGateReason } from "@/lib/billing/plan-entitlements";

const REASONS = new Set<ProGateReason>([
  "second_email",
  "second_calendar",
  "second_drive",
  "mcp",
  "api_key",
  "telegram",
  "webhooks",
  "fourth_member",
  "drive_context",
]);

export function parseProGateReason(value: string | null | undefined): ProGateReason | null {
  if (!value) return null;
  return REASONS.has(value as ProGateReason) ? (value as ProGateReason) : null;
}

type GateOptions = {
  isWorkspaceAdmin: boolean;
  monthlyAmountCents: number;
  yearlyDiscountPercent?: number;
  currency?: string;
  returnPath?: string;
};

export function useSubscribeProGate(_options: GateOptions) {
  const openGate = React.useCallback((_next: ProGateReason) => {
    // Commercial upgrade modal removed in self-hosted edition.
  }, []);

  const closeGate = React.useCallback(() => {
    // no-op
  }, []);

  return {
    openGate,
    closeGate,
    modal: null as React.ReactNode,
    open: false,
    reason: "mcp" as ProGateReason,
  };
}

export type SubscribeProGateProps = GateOptions & {
  open: boolean;
  onClose: () => void;
  reason: ProGateReason;
};
