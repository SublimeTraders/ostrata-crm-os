"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { updatePlatformFreeSeatPoolSizeAction } from "@/app/[locale]/admin/billing-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function PlatformFreeSeatsForm({
  freeSeatPoolSize: initialFreeSeatPoolSize,
}: {
  freeSeatPoolSize: number;
}) {
  const t = useTranslations("admin");
  const router = useRouter();
  const [freeSeats, setFreeSeats] = React.useState(String(initialFreeSeatPoolSize));
  const [pending, startTransition] = React.useTransition();
  const [message, setMessage] = React.useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);

  React.useEffect(() => {
    setFreeSeats(String(initialFreeSeatPoolSize));
  }, [initialFreeSeatPoolSize]);

  return (
    <section aria-labelledby="free-seats-heading" className="platform-admin-section">
      <h2
        id="free-seats-heading"
        className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
      >
        {t("freeSeatsBilling")}
      </h2>
      <form
        className="flex flex-col gap-[length:var(--space-5)] rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] px-[length:var(--space-6)] py-[length:var(--space-5)]"
        onSubmit={(event) => {
          event.preventDefault();
          setMessage(null);
          startTransition(async () => {
            const result = await updatePlatformFreeSeatPoolSizeAction({
              freeSeatPoolSize: Number(freeSeats),
            });
            if (result.ok) {
              setMessage({ tone: "ok", text: t("freeSeatsSaved") });
              router.refresh();
            } else {
              setMessage({ tone: "error", text: result.error });
            }
          });
        }}
      >
        <div>
          <p className="text-[length:var(--text-sm)] font-medium text-[var(--fg-1)]">
            {t("freeSeatPoolSize")}
          </p>
          <p className="mt-[length:var(--space-1)] text-[length:var(--text-xs)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
            {t("freeSeatPoolSizeHelp")}
          </p>
        </div>

        <div className="flex flex-col gap-[length:var(--space-2)]">
          <Label htmlFor="free-seat-pool">{t("freeSeatPoolSizeLabel")}</Label>
          <Input
            id="free-seat-pool"
            type="number"
            min={1}
            max={50}
            step={1}
            value={freeSeats}
            onChange={(event) => setFreeSeats(event.target.value)}
            className="font-mono tabular-nums sm:max-w-[12rem]"
            required
          />
        </div>

        {message ? (
          <p
            role={message.tone === "error" ? "alert" : "status"}
            className={
              message.tone === "error"
                ? "text-[length:var(--text-xs)] text-destructive"
                : "rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--success)_45%,var(--border-1))] bg-[color-mix(in_oklch,var(--success)_10%,var(--surface-2))] px-[length:var(--space-3)] py-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--success)]"
            }
          >
            {message.text}
          </p>
        ) : null}

        <div>
          <Button type="submit" disabled={pending}>
            {pending ? t("pricingSaving") : t("freeSeatsSave")}
          </Button>
        </div>
      </form>
    </section>
  );
}
