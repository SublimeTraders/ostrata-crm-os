"use client";

import * as React from "react";
import { useRouter } from "@/i18n/navigation";
import { useLocale, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export type AdminOrgPluginRow = {
  id: string;
  plugin_id: string;
  plugin_name: string;
  version: string;
  status: string;
  stripe_subscription_id: string | null;
  trial_ends_at: string | null;
  grace_ends_at: string | null;
  subscribed_at: string;
};

export type AdminCatalogPluginOption = {
  id: string;
  name: string;
  status: string;
};

const selectClass =
  "h-8 w-full min-w-0 rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] px-2 text-[length:var(--text-xs)] text-[var(--fg-2)]";

function readApiPayload<T extends Record<string, unknown>>(payload: unknown): T {
  if (
    payload &&
    typeof payload === "object" &&
    "data" in payload &&
    payload.data &&
    typeof payload.data === "object"
  ) {
    return payload.data as T;
  }
  return (payload ?? {}) as T;
}

function readApiErrorMessage(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== "object") return fallback;
  const wrapped = readApiPayload<{ error?: unknown }>(payload);
  if (typeof wrapped.error === "string" && wrapped.error) {
    return wrapped.error;
  }
  if (
    "error" in payload &&
    payload.error &&
    typeof payload.error === "object" &&
    "message" in payload.error &&
    typeof (payload.error as { message?: unknown }).message === "string"
  ) {
    return (payload.error as { message: string }).message;
  }
  return fallback;
}

function sourceLabel(
  row: AdminOrgPluginRow,
  t: ReturnType<typeof useTranslations<"admin">>,
): string {
  if (row.status === "trialing") return t("pluginSourceTrial");
  if (row.stripe_subscription_id?.trim()) return t("pluginSourceStripe");
  if (row.status === "active") return t("pluginSourcePlatformGrant");
  if (row.status === "grace") return t("pluginSourceGrace");
  return row.status;
}

function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function OrganizationPluginsPanel({
  organizationId,
  entitlements,
  catalog,
}: {
  organizationId: string;
  entitlements: AdminOrgPluginRow[];
  catalog: AdminCatalogPluginOption[];
}) {
  const router = useRouter();
  const t = useTranslations("admin");
  const locale = useLocale();
  const dateLocale = locale === "fr" ? "fr-FR" : "en-GB";

  const [pluginId, setPluginId] = React.useState(catalog[0]?.id ?? "");
  const [mode, setMode] = React.useState<"permanent" | "trial">("permanent");
  const [trialDays, setTrialDays] = React.useState("14");
  const [message, setMessage] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const [revokeTarget, setRevokeTarget] = React.useState<AdminOrgPluginRow | null>(null);
  const [extendRowId, setExtendRowId] = React.useState<string | null>(null);
  const [extendDate, setExtendDate] = React.useState("");

  const grantable = catalog.filter((p) => p.id);
  const visible = entitlements.filter((row) => row.status !== "purged");

  const openExtend = (row: AdminOrgPluginRow) => {
    setExtendRowId(row.id);
    setExtendDate(toDateInputValue(row.trial_ends_at));
    setMessage(null);
    setError(null);
  };

  const closeExtend = () => {
    if (!pending) {
      setExtendRowId(null);
      setExtendDate("");
    }
  };

  const bumpExtendDays = (days: number) => {
    const base = extendDate
      ? new Date(`${extendDate}T23:59:59.999Z`)
      : new Date();
    if (Number.isNaN(base.getTime()) || base.getTime() < Date.now()) {
      base.setTime(Date.now());
    }
    base.setUTCDate(base.getUTCDate() + days);
    setExtendDate(toDateInputValue(base.toISOString()));
  };

  const runGrant = () => {
    setMessage(null);
    setError(null);
    if (!pluginId) {
      setError(t("pluginGrantPickPlugin"));
      return;
    }
    startTransition(async () => {
      try {
        const body: Record<string, unknown> = {
          workspace_id: organizationId,
          plugin_id: pluginId,
          mode,
        };
        if (mode === "trial") {
          body.trial_days = Number(trialDays);
        }
        const response = await fetch("/api/admin/plugins/grant", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const payload = await response.json();
        if (!response.ok) {
          throw new Error(readApiErrorMessage(payload, t("pluginGrantFailed")));
        }
        setMessage(
          mode === "trial" ? t("pluginTrialGranted") : t("pluginPermanentGranted"),
        );
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : t("pluginGrantFailed"));
      }
    });
  };

  const runExtend = (row: AdminOrgPluginRow) => {
    setMessage(null);
    setError(null);
    if (!extendDate.trim()) {
      setError(t("orgPluginsExtendDateRequired"));
      return;
    }
    const ends = new Date(`${extendDate}T23:59:59.999Z`);
    if (Number.isNaN(ends.getTime()) || ends.getTime() <= Date.now()) {
      setError(t("orgPluginsExtendDateFuture"));
      return;
    }
    startTransition(async () => {
      try {
        const response = await fetch("/api/admin/plugins/grant", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            workspace_id: organizationId,
            plugin_id: row.plugin_id,
            mode: "trial",
            trial_ends_at: ends.toISOString(),
          }),
        });
        const payload = await response.json();
        if (!response.ok) {
          throw new Error(readApiErrorMessage(payload, t("pluginExtendFailed")));
        }
        setMessage(t("pluginTrialExtended"));
        setExtendRowId(null);
        setExtendDate("");
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : t("pluginExtendFailed"));
      }
    });
  };

  const runRevoke = (row: AdminOrgPluginRow) => {
    setMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        const response = await fetch("/api/admin/plugins/revoke", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            workspace_id: organizationId,
            plugin_id: row.plugin_id,
          }),
        });
        const payload = await response.json();
        if (!response.ok) {
          throw new Error(readApiErrorMessage(payload, t("pluginRevokeFailed")));
        }
        setMessage(t("pluginRevoked"));
        setRevokeTarget(null);
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : t("pluginRevokeFailed"));
        setRevokeTarget(null);
      }
    });
  };

  return (
    <section className="platform-admin-section" aria-labelledby="org-plugins-heading">
      <div>
        <h2
          id="org-plugins-heading"
          className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
        >
          {t("orgPluginsHeading")}
        </h2>
        <p className="mt-[length:var(--space-2)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
          {t("orgPluginsDesc")}
        </p>
      </div>

      {error ? (
        <p role="alert" className="text-[length:var(--text-sm)] text-[var(--danger)]">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="text-[length:var(--text-sm)] text-[var(--success)]">{message}</p>
      ) : null}

      <div className="platform-admin-card flex flex-col gap-[length:var(--space-4)]">
        <div className="grid gap-[length:var(--space-3)] sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-[length:var(--space-2)]">
            <Label htmlFor="admin-plugin-pick">{t("orgPluginsPickPlugin")}</Label>
            <select
              id="admin-plugin-pick"
              className={selectClass}
              value={pluginId}
              onChange={(e) => setPluginId(e.target.value)}
              disabled={pending || grantable.length === 0}
            >
              {grantable.length === 0 ? (
                <option value="">{t("noPluginsYet")}</option>
              ) : (
                grantable.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.status})
                  </option>
                ))
              )}
            </select>
          </div>
          <div className="flex flex-col gap-[length:var(--space-2)]">
            <Label htmlFor="admin-plugin-mode">{t("orgPluginsMode")}</Label>
            <select
              id="admin-plugin-mode"
              className={selectClass}
              value={mode}
              onChange={(e) =>
                setMode(e.target.value === "trial" ? "trial" : "permanent")
              }
              disabled={pending}
            >
              <option value="permanent">{t("orgPluginsModePermanent")}</option>
              <option value="trial">{t("orgPluginsModeTrial")}</option>
            </select>
          </div>
          {mode === "trial" ? (
            <div className="flex flex-col gap-[length:var(--space-2)]">
              <Label htmlFor="admin-plugin-trial-days">{t("orgPluginsTrialDays")}</Label>
              <Input
                id="admin-plugin-trial-days"
                type="number"
                min={1}
                value={trialDays}
                onChange={(e) => setTrialDays(e.target.value)}
                disabled={pending}
              />
            </div>
          ) : (
            <div />
          )}
          <div className="flex items-end">
            <Button
              type="button"
              size="sm"
              disabled={pending || !pluginId}
              onClick={runGrant}
            >
              {pending ? t("pluginGranting") : t("orgPluginsGrant")}
            </Button>
          </div>
        </div>
        {mode === "trial" ? (
          <div className="flex flex-wrap gap-[length:var(--space-2)]">
            {[7, 14, 30].map((days) => (
              <Button
                key={days}
                type="button"
                size="sm"
                variant="outline"
                disabled={pending}
                onClick={() => setTrialDays(String(days))}
              >
                {t("orgPluginsTrialPreset", { days })}
              </Button>
            ))}
          </div>
        ) : null}
      </div>

      {visible.length === 0 ? (
        <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">{t("orgPluginsEmpty")}</p>
      ) : (
        <ul className="flex flex-col gap-[length:var(--space-3)]">
          {visible.map((row) => {
            const canRevoke =
              !row.stripe_subscription_id?.trim() &&
              (row.status === "active" || row.status === "trialing");
            const canExtend =
              !row.stripe_subscription_id?.trim() && row.status === "trialing";
            const isExtending = extendRowId === row.id;
            return (
              <li
                key={row.id}
                className="flex flex-col gap-[length:var(--space-3)] rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-4)]"
              >
                <div className="flex flex-col gap-[length:var(--space-3)] sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="font-medium text-[var(--fg-1)]">{row.plugin_name}</p>
                    <p className="mt-1 text-[length:var(--text-xs)] text-[var(--fg-3)]">
                      <span className="font-mono">{row.plugin_id}</span>
                      {" · "}
                      {t("pluginVersion")}: {row.version}
                      {" · "}
                      <span
                        className={cn(
                          "font-medium",
                          (row.status === "active" || row.status === "trialing") &&
                            "text-[var(--success)]",
                          row.status === "grace" && "text-[var(--warning)]",
                        )}
                      >
                        {sourceLabel(row, t)}
                      </span>
                      {row.trial_ends_at ? (
                        <>
                          {" · "}
                          {t("pluginTrialEnds")}:{" "}
                          {new Date(row.trial_ends_at).toLocaleDateString(dateLocale)}
                        </>
                      ) : null}
                      {row.grace_ends_at && row.status === "grace" ? (
                        <>
                          {" · "}
                          {t("pluginGraceEnds")}:{" "}
                          {new Date(row.grace_ends_at).toLocaleDateString(dateLocale)}
                        </>
                      ) : null}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-[length:var(--space-2)]">
                    {canExtend ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={pending}
                        onClick={() =>
                          isExtending ? closeExtend() : openExtend(row)
                        }
                      >
                        {isExtending
                          ? t("orgPluginsExtendCancel")
                          : t("orgPluginsExtend")}
                      </Button>
                    ) : null}
                    {canRevoke ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={pending}
                        onClick={() => setRevokeTarget(row)}
                      >
                        {t("orgPluginsRevoke")}
                      </Button>
                    ) : null}
                  </div>
                </div>

                {isExtending ? (
                  <div className="flex flex-wrap items-end gap-x-[length:var(--space-3)] gap-y-[length:var(--space-2)] border-t border-[var(--border-1)] pt-[length:var(--space-3)]">
                    <div className="flex w-[11.5rem] flex-col gap-[length:var(--space-1)]">
                      <Label
                        htmlFor={`extend-trial-${row.id}`}
                        className="text-[length:var(--text-xs)] text-[var(--fg-3)]"
                      >
                        {t("orgPluginsExtendDate")}
                      </Label>
                      <Input
                        id={`extend-trial-${row.id}`}
                        type="date"
                        className="h-8"
                        value={extendDate}
                        min={toDateInputValue(new Date().toISOString())}
                        onChange={(e) => setExtendDate(e.target.value)}
                        disabled={pending}
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-[length:var(--space-2)] pb-px">
                      {[7, 14, 30].map((days) => (
                        <Button
                          key={days}
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-8 px-2 text-[length:var(--text-xs)]"
                          disabled={pending}
                          onClick={() => bumpExtendDays(days)}
                        >
                          {t("orgPluginsExtendPreset", { days })}
                        </Button>
                      ))}
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      className="h-8 shrink-0"
                      disabled={pending || !extendDate}
                      onClick={() => runExtend(row)}
                    >
                      {pending ? t("pluginExtending") : t("orgPluginsExtendSave")}
                    </Button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={revokeTarget != null}
        title={
          revokeTarget
            ? t("orgPluginsRevokeTitle", { name: revokeTarget.plugin_name })
            : ""
        }
        description={t("orgPluginsRevokeDesc")}
        confirmLabel={t("orgPluginsRevoke")}
        pending={pending}
        onClose={() => {
          if (!pending) setRevokeTarget(null);
        }}
        onConfirm={() => {
          if (revokeTarget) runRevoke(revokeTarget);
        }}
      />
    </section>
  );
}
