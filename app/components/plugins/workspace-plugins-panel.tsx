"use client";

/**
 * Workspace Plugins Panel (Lot3)
 *
 * Subscribe uses the org card when present; otherwise opens Stripe Checkout Elements.
 */

import { Puzzle } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { StripeCheckoutForm } from "@/components/billing/stripe-checkout-form";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { InfoHint } from "@/components/ui/info-hint";
import { formatMoneyCents } from "@/lib/billing/pricing";
import { cn } from "@/lib/utils";

type CatalogPlugin = {
  id: string;
  name: string;
  description: string;
  icon: string | null;
  status: string;
  stripe_product_id: string | null;
  stripe_price_id: string | null;
  monthly_amount_cents: number | null;
  plugin_versions: Array<{ version: string; is_latest: boolean }>;
};

type WorkspacePlugin = {
  id: string;
  workspace_id: string;
  plugin_id: string;
  version: string;
  status: "active" | "trialing" | "canceling" | "grace" | "purged";
  stripe_subscription_id?: string | null;
  stripe_price_id: string | null;
  subscribed_at: string;
  cancel_requested_at: string | null;
  grace_ends_at: string | null;
  trial_ends_at?: string | null;
};

type Props = {
  catalogPlugins: CatalogPlugin[];
  workspacePlugins: WorkspacePlugin[];
  workspaceId: string;
  canMutate: boolean;
  checkoutSessionId?: string | null;
};

function StatusDot({ tone }: { tone: "success" | "warning" | "neutral" }) {
  const color =
    tone === "success"
      ? "bg-[var(--success)]"
      : tone === "warning"
        ? "bg-[var(--warning)]"
        : "bg-[var(--fg-4)]";
  return <span className={cn("size-1.5 shrink-0 rounded-full", color)} aria-hidden />;
}

function mapSubscribeError(
  code: string,
  t: ReturnType<typeof useTranslations<"plugins">>,
): string {
  if (code === "no_stripe_price") return t("priceNotConfigured");
  if (code === "already_subscribed") return t("alreadySubscribed");
  if (code === "payment_failed") return t("paymentFailed");
  if (code === "stripe_not_configured") return t("stripeNotConfigured");
  return t("subscribeFailed");
}

/** Internal plugin APIs use `apiJson`, which wraps the body as `{ data: T }`. */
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

export function WorkspacePluginsPanel({
  catalogPlugins,
  workspacePlugins,
  workspaceId,
  canMutate,
  checkoutSessionId = null,
}: Props) {
  const router = useRouter();
  const t = useTranslations("plugins");
  const tBilling = useTranslations("billing");
  const locale = useLocale();
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checkout, setCheckout] = useState<{
    pluginId: string;
    clientSecret: string;
    email: string | null;
  } | null>(null);
  const [finalizing, setFinalizing] = useState(Boolean(checkoutSessionId));
  const [confirmCancelPlugin, setConfirmCancelPlugin] = useState<CatalogPlugin | null>(
    null,
  );
  const checkoutAnchorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!checkout) return;
    const frame = requestAnimationFrame(() => {
      checkoutAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
    return () => cancelAnimationFrame(frame);
  }, [checkout]);

  useEffect(() => {
    if (!checkoutSessionId) return;

    let cancelled = false;
    let attempts = 0;

    async function finalize() {
      setFinalizing(true);
      setError(null);
      while (!cancelled && attempts < 5) {
        attempts += 1;
        try {
          const response = await fetch("/api/plugins/finalize-checkout", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              workspace_id: workspaceId,
              session_id: checkoutSessionId,
            }),
          });
          const payload = await response.json();
          const data = readApiPayload<{ success?: boolean; error?: string }>(payload);
          if (response.ok && data.success) {
            if (!cancelled) {
              setFinalizing(false);
              router.replace("/dashboard/plugins");
              router.refresh();
            }
            return;
          }
          if (data.error !== "subscription_pending") {
            if (!cancelled) {
              setError(mapSubscribeError(String(data.error || ""), t));
              setFinalizing(false);
            }
            return;
          }
        } catch {
          // retry
        }
        await new Promise((resolve) => setTimeout(resolve, 800));
      }
      if (!cancelled) {
        setError(t("subscribeFailed"));
        setFinalizing(false);
      }
    }

    void finalize();
    return () => {
      cancelled = true;
    };
  }, [checkoutSessionId, workspaceId, router, t]);

  const getPluginSubscription = (pluginId: string) => {
    return workspacePlugins.find((p) => p.plugin_id === pluginId);
  };

  const handleSubscribe = async (pluginId: string) => {
    if (!canMutate) return;

    setLoading(pluginId);
    setError(null);
    setCheckout(null);

    try {
      const returnUrl = `${window.location.origin}${window.location.pathname}?checkout=complete&plugin_id=${encodeURIComponent(pluginId)}&session_id={CHECKOUT_SESSION_ID}`;

      const response = await fetch("/api/plugins/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspace_id: workspaceId,
          plugin_id: pluginId,
          return_url: returnUrl,
          locale: locale === "fr" ? "fr" : "en",
        }),
      });

      const payload = await response.json();
      const data = readApiPayload<{
        mode?: string;
        client_secret?: string;
        email?: string | null;
        error?: string;
      }>(payload);

      if (!response.ok) {
        throw new Error(
          mapSubscribeError(
            String(data.error || readApiErrorMessage(payload, "")),
            t,
          ),
        );
      }

      if (data.mode === "checkout" && data.client_secret) {
        setCheckout({
          pluginId,
          clientSecret: data.client_secret,
          email: typeof data.email === "string" ? data.email : null,
        });
        return;
      }

      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("subscribeFailed"));
    } finally {
      setLoading(null);
    }
  };

  const handleCancel = async (pluginId: string) => {
    if (!canMutate) return;

    setLoading(pluginId);
    setError(null);

    try {
      const response = await fetch("/api/plugins/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspace_id: workspaceId,
          plugin_id: pluginId,
        }),
      });

      const payload = await response.json();
      const data = readApiPayload<{ success?: boolean; error?: string }>(payload);

      if (!response.ok) {
        throw new Error(
          typeof data.error === "string"
            ? data.error
            : readApiErrorMessage(payload, t("cancelFailed")),
        );
      }

      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("cancelFailed"));
    } finally {
      setLoading(null);
      setConfirmCancelPlugin(null);
    }
  };

  const cancelPending =
    confirmCancelPlugin != null && loading === confirmCancelPlugin.id;

  if (catalogPlugins.length === 0) {
    return (
      <section className="platform-admin-section" aria-labelledby="plugins-empty-heading">
        <h2 id="plugins-empty-heading" className="sr-only">
          {t("title")}
        </h2>
        <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">{t("noPluginsAvailable")}</p>
      </section>
    );
  }

  return (
    <section className="platform-admin-section" aria-labelledby="plugins-list-heading">
      <h2 id="plugins-list-heading" className="sr-only">
        {t("title")}
      </h2>

      {finalizing ? (
        <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">{t("finalizingCheckout")}</p>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[color-mix(in_oklch,var(--danger)_10%,transparent)] px-[length:var(--space-4)] py-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--danger)]"
        >
          {error}
        </p>
      ) : null}

      <ul className="flex flex-col gap-[length:var(--space-4)]">
        {catalogPlugins.map((plugin) => {
          const subscription = getPluginSubscription(plugin.id);
          const version = plugin.plugin_versions[0]?.version || "0.0.0";
          const isTrialing = subscription?.status === "trialing";
          const isStripeActive =
            subscription?.status === "active" &&
            Boolean(subscription.stripe_subscription_id?.trim());
          const isPlatformGrant =
            subscription?.status === "active" &&
            !subscription.stripe_subscription_id?.trim();
          const isActive = subscription?.status === "active";
          const isGrace = subscription?.status === "grace";
          const isLoading = loading === plugin.id;
          const unlisted = plugin.status !== "published";
          const canSubscribe =
            plugin.status === "published" &&
            !!plugin.stripe_price_id &&
            plugin.monthly_amount_cents != null;
          const canResubscribe =
            !!plugin.stripe_price_id && plugin.monthly_amount_cents != null;
          const showCheckout = checkout?.pluginId === plugin.id;
          const dateLocale = locale === "fr" ? "fr-FR" : "en-GB";

          return (
            <li
              key={plugin.id}
              className="flex flex-col gap-[length:var(--space-4)] rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-5)]"
            >
              <div className="flex flex-col gap-[length:var(--space-4)] sm:flex-row sm:items-start sm:justify-between">
                <div className="flex min-w-0 flex-1 items-start gap-[length:var(--space-3)]">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] text-[var(--fg-2)]">
                    <Puzzle className="size-5" strokeWidth={1.5} aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-[length:var(--text-base)] font-semibold text-[var(--fg-1)]">
                      {plugin.name}
                    </h3>
                    <p className="mt-[length:var(--space-1)] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
                      {plugin.description}
                    </p>
                    {unlisted && subscription ? (
                      <p className="mt-[length:var(--space-2)] text-[length:var(--text-xs)] text-[var(--fg-3)]">
                        {tBilling("pluginSubscriptionUnlisted")}
                      </p>
                    ) : null}
                    <div className="mt-[length:var(--space-3)] flex flex-wrap items-center gap-x-[length:var(--space-3)] gap-y-1 text-[length:var(--text-xs)] text-[var(--fg-3)]">
                      {plugin.monthly_amount_cents != null ? (
                        <span className="text-[length:var(--text-sm)] font-medium text-[var(--fg-1)]">
                          {formatMoneyCents(plugin.monthly_amount_cents, "eur", locale)}
                          <span className="ml-1 font-normal text-[var(--fg-3)]">
                            {t("pricePerMonthHt")}
                          </span>
                        </span>
                      ) : (
                        <span>{t("priceNotConfigured")}</span>
                      )}
                      <span>
                        {t("version")}: {version}
                      </span>
                      {subscription ? (
                        <span
                          className={cn(
                            "inline-flex items-center gap-[length:var(--space-2)] font-medium",
                            (isActive || isTrialing) && "text-[var(--success)]",
                            isGrace && "text-[var(--warning)]",
                            !isActive && !isTrialing && !isGrace && "text-[var(--fg-3)]",
                          )}
                        >
                          <StatusDot
                            tone={
                              isActive || isTrialing
                                ? "success"
                                : isGrace
                                  ? "warning"
                                  : "neutral"
                            }
                          />
                          {isTrialing
                            ? t("statusTrial")
                            : isPlatformGrant
                              ? t("statusPlatformGrant")
                              : isActive
                                ? t("statusActive")
                                : isGrace
                                  ? t("statusGrace")
                                  : `${t("status")}: ${subscription.status}`}
                        </span>
                      ) : null}
                      {isTrialing && subscription?.trial_ends_at ? (
                        <span className="text-[var(--fg-2)]">
                          {t("trialEnds")}:{" "}
                          {new Date(subscription.trial_ends_at).toLocaleDateString(dateLocale)}
                        </span>
                      ) : null}
                      {isGrace && subscription?.grace_ends_at ? (
                        <span className="inline-flex items-center gap-[length:var(--space-1)] text-[var(--warning)]">
                          <span>
                            {t("graceEnds")}:{" "}
                            {new Date(subscription.grace_ends_at).toLocaleDateString(dateLocale)}
                          </span>
                          <InfoHint label={t("gracePurgeHintLabel")}>
                            {t("gracePurgeHint")}
                          </InfoHint>
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-[length:var(--space-2)] self-end sm:self-start">
                  {!subscription && canMutate && !showCheckout ? (
                    <Button
                      type="button"
                      size="sm"
                      disabled={isLoading || !canSubscribe || finalizing}
                      title={!canSubscribe ? t("priceNotConfigured") : undefined}
                      onClick={() => void handleSubscribe(plugin.id)}
                    >
                      {isLoading ? t("subscribing") : t("subscribe")}
                    </Button>
                  ) : null}

                  {isStripeActive && canMutate ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isLoading}
                      onClick={() => setConfirmCancelPlugin(plugin)}
                    >
                      {isLoading ? t("canceling") : t("cancel")}
                    </Button>
                  ) : null}

                  {(isGrace || isTrialing) && canMutate && !showCheckout ? (
                    <Button
                      type="button"
                      size="sm"
                      disabled={isLoading || !canResubscribe || finalizing}
                      title={!canResubscribe ? t("priceNotConfigured") : undefined}
                      onClick={() => void handleSubscribe(plugin.id)}
                    >
                      {isLoading
                        ? isGrace
                          ? t("resubscribing")
                          : t("subscribing")
                        : isGrace
                          ? t("resubscribe")
                          : t("subscribe")}
                    </Button>
                  ) : null}

                  {subscription && !canMutate ? (
                    <span className="text-[length:var(--text-sm)] text-[var(--fg-3)]">
                      {isTrialing
                        ? t("statusTrial")
                        : isPlatformGrant
                          ? t("statusPlatformGrant")
                          : isActive
                            ? t("statusActive")
                            : isGrace
                              ? t("statusGrace")
                              : subscription.status}
                    </span>
                  ) : null}
                </div>
              </div>

              {showCheckout && checkout ? (
                <div
                  ref={checkoutAnchorRef}
                  className="border-t border-[var(--border-1)] pt-[length:var(--space-4)]"
                >
                  <p className="mb-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
                    {t("checkoutRequired")}
                  </p>
                  <StripeCheckoutForm
                    clientSecret={checkout.clientSecret}
                    email={checkout.email}
                    submitLabel={t("subscribe")}
                    variant="slim"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="mt-[length:var(--space-3)]"
                    onClick={() => setCheckout(null)}
                  >
                    {t("cancel")}
                  </Button>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>

      {!canMutate ? (
        <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">{t("onlyAdminsCanMutate")}</p>
      ) : null}

      <ConfirmDialog
        open={confirmCancelPlugin != null}
        title={
          confirmCancelPlugin
            ? t("cancelConfirmTitle", { name: confirmCancelPlugin.name })
            : ""
        }
        description={confirmCancelPlugin ? t("cancelConfirm") : null}
        confirmLabel={t("cancelConfirmAction")}
        pending={cancelPending}
        onClose={() => {
          if (!cancelPending) setConfirmCancelPlugin(null);
        }}
        onConfirm={() => {
          if (confirmCancelPlugin) {
            void handleCancel(confirmCancelPlugin.id);
          }
        }}
      />
    </section>
  );
}
