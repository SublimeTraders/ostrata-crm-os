"use client";

import * as React from "react";
import { useRouter } from "next/navigation";

import { grantOrganizationAiCreditsAction, setOrganizationAiCreditBalancesAction } from "@/app/[locale]/admin/organization-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type AdminOrgWalletView = {
  available: boolean;
  allowanceMicrocents: number;
  purchasedMicrocents: number;
  monthlyAllowanceCents: number;
  creditPeriod: string | null;
};

function eur(microcents: number): string {
  return new Intl.NumberFormat("en-IE", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(microcents / 1_000_000);
}

/**
 * Platform admin → workspace detail: AI credit wallet snapshot + manual grant
 * (purchased bucket, `admin_grant` ledger entry with note + actor).
 */
export function OrganizationAiCreditsPanel({
  organizationId,
  wallet,
  canAdjustBalances,
}: {
  organizationId: string;
  wallet: AdminOrgWalletView;
  /** `aiCredits` permission — set exact balances, including zero, for testing. */
  canAdjustBalances: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();
  const [amount, setAmount] = React.useState("");
  const [note, setNote] = React.useState("");
  const [message, setMessage] = React.useState<string | null>(null);
  const [allowanceEur, setAllowanceEur] = React.useState(() =>
    (Math.max(0, wallet.allowanceMicrocents) / 1_000_000).toFixed(2),
  );
  const [purchasedEur, setPurchasedEur] = React.useState(() =>
    (wallet.purchasedMicrocents / 1_000_000).toFixed(2),
  );
  const [balanceNote, setBalanceNote] = React.useState("");

  const walletKey = `${wallet.allowanceMicrocents}:${wallet.purchasedMicrocents}`;
  const [prevWalletKey, setPrevWalletKey] = React.useState(walletKey);
  if (walletKey !== prevWalletKey) {
    setPrevWalletKey(walletKey);
    setAllowanceEur((Math.max(0, wallet.allowanceMicrocents) / 1_000_000).toFixed(2));
    setPurchasedEur((wallet.purchasedMicrocents / 1_000_000).toFixed(2));
  }

  const grant = () => {
    startTransition(async () => {
      const parsed = Number(amount);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        setMessage("Enter a positive amount in EUR.");
        return;
      }
      const result = await grantOrganizationAiCreditsAction(
        organizationId,
        Math.round(parsed * 100),
        note,
      );
      if (result.ok) {
        setMessage(`Granted ${eur(Math.round(parsed * 100) * 10_000)}.`);
        setAmount("");
        setNote("");
        router.refresh();
      } else {
        setMessage(result.error);
      }
    });
  };

  const setBalances = () => {
    startTransition(async () => {
      const allowance = Number(allowanceEur);
      const purchased = Number(purchasedEur);
      if (!Number.isFinite(allowance) || allowance < 0) {
        setMessage("Allowance must be zero or a positive amount.");
        return;
      }
      if (!Number.isFinite(purchased)) {
        setMessage("Enter a purchased balance.");
        return;
      }
      const result = await setOrganizationAiCreditBalancesAction(
        organizationId,
        allowance,
        purchased,
        balanceNote,
      );
      if (result.ok) {
        setMessage("Balances updated.");
        setBalanceNote("");
        router.refresh();
      } else {
        setMessage(result.error);
      }
    });
  };

  return (
    <div className="h-full rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-6)]">
      <h2 className="text-[length:var(--text-md)] font-semibold text-[var(--fg-1)]">
        AI credits
      </h2>
      <p className="mt-[length:var(--space-2)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
        Monthly allowance resets each UTC month; manual grants land in the
        purchased bucket and never expire.
      </p>

      {wallet.available ? (
        <dl className="mt-[length:var(--space-5)] grid gap-3 text-[length:var(--text-sm)] sm:grid-cols-3">
          <div>
            <dt className="text-[var(--fg-3)]">Allowance left</dt>
            <dd className="font-medium tabular-nums text-[var(--fg-1)]">
              {eur(Math.max(0, wallet.allowanceMicrocents))}
              <span className="text-[var(--fg-4)]">
                {" "}
                / {eur(wallet.monthlyAllowanceCents * 10_000)}
              </span>
            </dd>
          </div>
          <div>
            <dt className="text-[var(--fg-3)]">Purchased balance</dt>
            <dd
              className={
                wallet.purchasedMicrocents < 0
                  ? "font-medium tabular-nums text-destructive"
                  : "font-medium tabular-nums text-[var(--fg-1)]"
              }
            >
              {eur(wallet.purchasedMicrocents)}
            </dd>
          </div>
          <div>
            <dt className="text-[var(--fg-3)]">Credit period</dt>
            <dd className="font-mono text-[length:var(--text-xs)] text-[var(--fg-2)]">
              {wallet.creditPeriod ?? "—"}
            </dd>
          </div>
        </dl>
      ) : (
        <p className="mt-[length:var(--space-5)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
          Wallet unavailable (migration pending or infrastructure error).
        </p>
      )}

      <div
        className={
          canAdjustBalances && wallet.available
            ? "mt-[length:var(--space-5)] grid items-start gap-[length:var(--space-6)] lg:grid-cols-2"
            : "mt-[length:var(--space-5)]"
        }
      >
        <div className="flex flex-col gap-[length:var(--space-3)]">
          <div>
            <h3 className="text-[length:var(--text-sm)] font-semibold text-[var(--fg-1)]">
              Grant credits
            </h3>
            <p className="mt-1 text-[length:var(--text-xs)] text-[var(--fg-3)]">
              Adds this amount to the purchased balance.
            </p>
          </div>
          <div className="flex flex-col gap-[length:var(--space-2)]">
            <Label htmlFor="ai-grant-amount">Grant amount (EUR)</Label>
            <Input
              id="ai-grant-amount"
              type="number"
              min={0.01}
              step={0.01}
              placeholder="25.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="font-mono tabular-nums"
            />
          </div>
          <div className="flex flex-col gap-[length:var(--space-2)]">
            <Label htmlFor="ai-grant-note">Note (ledger)</Label>
            <Input
              id="ai-grant-note"
              placeholder="e.g. onboarding goodwill credit"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          <div>
            <Button type="button" disabled={pending || !wallet.available} onClick={grant}>
              Grant credits
            </Button>
          </div>
        </div>

        {canAdjustBalances && wallet.available ? (
          <div className="flex flex-col gap-[length:var(--space-3)] lg:border-l lg:border-[var(--border-1)] lg:pl-[length:var(--space-6)]">
            <div>
              <h3 className="text-[length:var(--text-sm)] font-semibold text-[var(--fg-1)]">
                Set balances
              </h3>
              <p className="mt-1 text-[length:var(--text-xs)] text-[var(--fg-3)]">
                Writes the wallet to these exact amounts. Set both to 0 to test the
                out-of-credits state.
              </p>
            </div>
            <div className="grid gap-[length:var(--space-3)] sm:grid-cols-2">
              <div className="flex flex-col gap-[length:var(--space-2)]">
                <Label htmlFor="ai-set-allowance">Allowance left (EUR)</Label>
                <Input
                  id="ai-set-allowance"
                  type="number"
                  min={0}
                  step={0.01}
                  value={allowanceEur}
                  onChange={(e) => setAllowanceEur(e.target.value)}
                  className="font-mono tabular-nums"
                />
              </div>
              <div className="flex flex-col gap-[length:var(--space-2)]">
                <Label htmlFor="ai-set-purchased">Purchased balance (EUR)</Label>
                <Input
                  id="ai-set-purchased"
                  type="number"
                  step={0.01}
                  value={purchasedEur}
                  onChange={(e) => setPurchasedEur(e.target.value)}
                  className="font-mono tabular-nums"
                />
              </div>
            </div>
            <div className="flex flex-col gap-[length:var(--space-2)]">
              <Label htmlFor="ai-set-note">Note (ledger)</Label>
              <Input
                id="ai-set-note"
                placeholder="e.g. zeroed for credits-exhausted test"
                value={balanceNote}
                onChange={(e) => setBalanceNote(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" disabled={pending} onClick={setBalances}>
                Set balances
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                onClick={() => {
                  setAllowanceEur("0.00");
                  setPurchasedEur("0.00");
                }}
              >
                Fill zeros
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      {message ? (
        <p className="mt-[length:var(--space-4)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
          {message}
        </p>
      ) : null}
    </div>
  );
}
