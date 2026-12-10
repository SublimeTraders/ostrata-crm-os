"use client";

/**
 * Admin Plugin Editor (Lot3)
 *
 * Edit listing status (draft/published) and monthly list price (excl. VAT).
 * Saving a price creates/archives Stripe Product + Price like seat pricing.
 */

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatMoneyCents } from "@/lib/billing/pricing";

type Plugin = {
  id: string;
  name: string;
  description: string;
  icon: string | null;
  status: "draft" | "published";
  stripe_product_id: string | null;
  stripe_price_id?: string | null;
  monthly_amount_cents?: number | null;
  stripe_prices_synced_at?: string | null;
};

type Props = {
  plugin: Plugin;
};

function formatSyncedAt(iso: string, locale: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function AdminPluginEditor({ plugin }: Props) {
  const router = useRouter();
  const t = useTranslations("admin");
  const locale = useLocale();
  const [isEditing, setIsEditing] = useState(false);
  const [status, setStatus] = useState(plugin.status);
  const [monthlyEuros, setMonthlyEuros] = useState(
    plugin.monthly_amount_cents != null
      ? (plugin.monthly_amount_cents / 100).toFixed(2)
      : "",
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [syncedAt, setSyncedAt] = useState(plugin.stripe_prices_synced_at ?? null);
  const [stripePriceId, setStripePriceId] = useState(plugin.stripe_price_id ?? null);

  const handleSave = async () => {
    setLoading(true);
    setError(null);
    setSuccess(null);

    try {
      const body: Record<string, unknown> = {
        plugin_id: plugin.id,
        status,
      };

      if (monthlyEuros.trim() !== "") {
        const euros = Number(monthlyEuros);
        if (!Number.isFinite(euros) || euros < 1) {
          throw new Error(t("pluginInvalidMonthlyAmount"));
        }
        body.monthly_amount_euros = euros;
      }

      const response = await fetch("/api/admin/plugins/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const payload = await response.json();
      const data =
        payload &&
        typeof payload === "object" &&
        "data" in payload &&
        payload.data &&
        typeof payload.data === "object"
          ? (payload.data as Record<string, unknown>)
          : (payload as Record<string, unknown>);

      if (!response.ok) {
        const errorValue = data.error;
        throw new Error(
          typeof errorValue === "string"
            ? errorValue
            : t("pluginUpdateFailed"),
        );
      }

      if (typeof data.stripe_price_id === "string") {
        setStripePriceId(data.stripe_price_id);
      }
      if (typeof data.stripe_prices_synced_at === "string") {
        setSyncedAt(data.stripe_prices_synced_at);
        setSuccess(t("pluginPricingSyncSuccess"));
      }

      setIsEditing(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("pluginUpdateFailed"));
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    setStatus(plugin.status);
    setMonthlyEuros(
      plugin.monthly_amount_cents != null
        ? (plugin.monthly_amount_cents / 100).toFixed(2)
        : "",
    );
    setError(null);
    setSuccess(null);
    setIsEditing(false);
  };

  if (!isEditing) {
    return (
      <div className="flex flex-col items-end gap-[length:var(--space-2)]">
        {plugin.monthly_amount_cents != null ? (
          <p className="text-[length:var(--text-sm)] font-medium text-[var(--fg-1)]">
            {formatMoneyCents(plugin.monthly_amount_cents, "eur", locale)}
            <span className="ml-1 font-normal text-[var(--fg-3)]">
              {t("pluginPricePerMonthHt")}
            </span>
          </p>
        ) : (
          <p className="text-[length:var(--text-sm)] text-[var(--fg-4)]">
            {t("pluginPriceNotSet")}
          </p>
        )}
        <Button type="button" variant="ghost" size="sm" onClick={() => setIsEditing(true)}>
          {t("pluginEdit")}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex w-full max-w-sm flex-col gap-[length:var(--space-4)] border-t border-[var(--border-1)] pt-[length:var(--space-4)] sm:border-t-0 sm:border-l sm:pl-[length:var(--space-5)] sm:pt-0">
      <p className="text-[length:var(--text-sm)] font-semibold text-[var(--fg-1)]">
        {t("pluginEditHeading")}
      </p>
      <p className="text-[length:var(--text-xs)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
        {t("pluginPricingHelp")}
      </p>

      {error ? (
        <p role="alert" className="text-[length:var(--text-sm)] text-[var(--danger)]">
          {error}
        </p>
      ) : null}
      {success ? (
        <p role="status" className="text-[length:var(--text-sm)] text-[var(--success)]">
          {success}
        </p>
      ) : null}

      <div className="flex flex-col gap-[length:var(--space-2)]">
        <Label htmlFor={`plugin-status-${plugin.id}`}>{t("pluginStatus")}</Label>
        <select
          id={`plugin-status-${plugin.id}`}
          value={status}
          onChange={(e) => setStatus(e.target.value as typeof status)}
          className="flex h-9 w-full rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] px-3 py-1 text-[length:var(--text-sm)] text-[var(--fg-1)] shadow-none focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
        >
          <option value="draft">{t("pluginStatusDraft")}</option>
          <option value="published">{t("pluginStatusPublished")}</option>
        </select>
        <p className="text-[length:var(--text-xs)] text-[var(--fg-4)]">
          {t("pluginStatusListingHint")}
        </p>
      </div>

      <div className="flex flex-col gap-[length:var(--space-2)]">
        <Label htmlFor={`plugin-monthly-${plugin.id}`}>{t("pluginMonthlyPriceHt")}</Label>
        <Input
          id={`plugin-monthly-${plugin.id}`}
          type="number"
          min={1}
          step="0.01"
          value={monthlyEuros}
          onChange={(e) => setMonthlyEuros(e.target.value)}
          placeholder="29.00"
        />
        <p className="text-[length:var(--text-xs)] text-[var(--fg-4)]">
          {t("pluginMonthlyPriceHint")}
        </p>
      </div>

      {(syncedAt || stripePriceId) && (
        <p className="font-mono text-[length:var(--text-2xs)] text-[var(--fg-4)]">
          {syncedAt
            ? t("pluginSyncedAt", { when: formatSyncedAt(syncedAt, locale) })
            : null}
          {stripePriceId ? ` · ${stripePriceId}` : null}
        </p>
      )}

      <div className="flex flex-wrap gap-[length:var(--space-2)]">
        <Button type="button" size="sm" disabled={loading} onClick={handleSave}>
          {loading ? t("pluginSaving") : t("pluginSave")}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={loading}
          onClick={handleCancel}
        >
          {t("pluginCancelEdit")}
        </Button>
      </div>
    </div>
  );
}
