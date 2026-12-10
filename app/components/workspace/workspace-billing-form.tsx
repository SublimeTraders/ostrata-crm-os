"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";

import { updateWorkspaceBillingAction } from "@/app/[locale]/dashboard/(configure)/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CRM_COUNTRIES } from "@/lib/workspace/country-field";
import type { WorkspaceBillingProfile } from "@/lib/workspace/workspace-billing";

const SELECT_CLASS =
  "h-10 w-full rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] px-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--fg-1)] outline-none focus-visible:border-[var(--border-2)] focus-visible:shadow-[var(--shadow-focus)]";

type WorkspaceBillingFormProps = {
  initialProfile: WorkspaceBillingProfile;
  /** Hide outer section chrome when nested in Billing manage panel. */
  embedded?: boolean;
};

export function WorkspaceBillingForm({
  initialProfile,
  embedded = false,
}: WorkspaceBillingFormProps) {
  const t = useTranslations("configure.settingsForm.billing");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const [profile, setProfile] = React.useState(initialProfile);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const [prevInitialProfile, setPrevInitialProfile] = React.useState(initialProfile);
  if (initialProfile !== prevInitialProfile) {
    setPrevInitialProfile(initialProfile);
    if (JSON.stringify(profile) !== JSON.stringify(initialProfile)) {
      setProfile(initialProfile);
    }
  }

  const isDirty = JSON.stringify(profile) !== JSON.stringify(initialProfile);

  function updateField<K extends keyof WorkspaceBillingProfile>(
    key: K,
    value: WorkspaceBillingProfile[K],
  ) {
    setProfile((current) => ({ ...current, [key]: value }));
  }

  function errorMessage(code: string): string {
    const key = `errors.${code}` as Parameters<typeof t>[0];
    return t.has(key) ? t(key) : t("errors.unknown");
  }

  const formCard = (
    <div
      className={
        embedded
          ? "rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] px-[length:var(--space-5)] py-[length:var(--space-5)]"
          : "platform-admin-card mt-[length:var(--space-2)] max-w-xl"
      }
    >
      <div className="grid gap-[length:var(--space-4)] sm:grid-cols-2">
        <div className="flex flex-col gap-[length:var(--space-2)] sm:col-span-2">
          <Label htmlFor="billing-legal-name">{t("legalName")}</Label>
          <Input
            id="billing-legal-name"
            value={profile.legalName}
            disabled={pending}
            onChange={(event) => updateField("legalName", event.target.value)}
            className="h-10 border-[var(--border-1)] bg-[var(--surface-2)]"
          />
        </div>

        <div className="flex flex-col gap-[length:var(--space-2)] sm:col-span-2">
          <Label htmlFor="billing-address-line1">{t("addressLine1")}</Label>
          <Input
            id="billing-address-line1"
            value={profile.addressLine1}
            disabled={pending}
            onChange={(event) => updateField("addressLine1", event.target.value)}
            className="h-10 border-[var(--border-1)] bg-[var(--surface-2)]"
          />
        </div>

        <div className="flex flex-col gap-[length:var(--space-2)] sm:col-span-2">
          <Label htmlFor="billing-address-line2">{t("addressLine2")}</Label>
          <Input
            id="billing-address-line2"
            value={profile.addressLine2}
            disabled={pending}
            onChange={(event) => updateField("addressLine2", event.target.value)}
            className="h-10 border-[var(--border-1)] bg-[var(--surface-2)]"
            placeholder={t("optional")}
          />
        </div>

        <div className="flex flex-col gap-[length:var(--space-2)]">
          <Label htmlFor="billing-city">{t("city")}</Label>
          <Input
            id="billing-city"
            value={profile.city}
            disabled={pending}
            onChange={(event) => updateField("city", event.target.value)}
            className="h-10 border-[var(--border-1)] bg-[var(--surface-2)]"
          />
        </div>

        <div className="flex flex-col gap-[length:var(--space-2)]">
          <Label htmlFor="billing-postal-code">{t("postalCode")}</Label>
          <Input
            id="billing-postal-code"
            value={profile.postalCode}
            disabled={pending}
            onChange={(event) => updateField("postalCode", event.target.value)}
            className="h-10 border-[var(--border-1)] bg-[var(--surface-2)]"
          />
        </div>

        <div className="flex flex-col gap-[length:var(--space-2)]">
          <Label htmlFor="billing-region">{t("region")}</Label>
          <Input
            id="billing-region"
            value={profile.region}
            disabled={pending}
            onChange={(event) => updateField("region", event.target.value)}
            className="h-10 border-[var(--border-1)] bg-[var(--surface-2)]"
            placeholder={t("optional")}
          />
        </div>

        <div className="flex flex-col gap-[length:var(--space-2)]">
          <Label htmlFor="billing-country">{t("country")}</Label>
          <select
            id="billing-country"
            value={profile.countryCode}
            disabled={pending}
            onChange={(event) => updateField("countryCode", event.target.value)}
            className={SELECT_CLASS}
          >
            <option value="">{t("selectCountry")}</option>
            {CRM_COUNTRIES.map((country) => (
              <option key={country.apiName} value={country.apiName}>
                {country.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-[length:var(--space-2)]">
          <Label htmlFor="billing-email">{t("billingEmail")}</Label>
          <Input
            id="billing-email"
            type="email"
            value={profile.email}
            disabled={pending}
            onChange={(event) => updateField("email", event.target.value)}
            className="h-10 border-[var(--border-1)] bg-[var(--surface-2)]"
          />
        </div>

        <div className="flex flex-col gap-[length:var(--space-2)] sm:col-span-2">
          <Label htmlFor="billing-tax-id">{t("taxId")}</Label>
          <Input
            id="billing-tax-id"
            value={profile.taxId}
            disabled={pending}
            onChange={(event) => updateField("taxId", event.target.value)}
            className="h-10 max-w-xs border-[var(--border-1)] bg-[var(--surface-2)]"
            placeholder={t("optional")}
          />
        </div>
      </div>

      {error ? (
        <p
          role="alert"
          className="mt-[length:var(--space-4)] text-[length:var(--text-sm)] text-[var(--danger)]"
        >
          {error}
        </p>
      ) : null}

      <div className="mt-[length:var(--space-5)] flex justify-end border-t border-[var(--border-1)] pt-[length:var(--space-5)]">
        <Button
          type="button"
          disabled={!isDirty || pending}
          onClick={() => {
            setError(null);
            startTransition(async () => {
              const result = await updateWorkspaceBillingAction(profile);
              if (result.ok) {
                router.refresh();
                return;
              }
              setError(errorMessage(result.error));
            });
          }}
        >
          {pending ? tCommon("saving") : t("saveBillingDetails")}
        </Button>
      </div>
    </div>
  );

  if (embedded) {
    return formCard;
  }

  return (
    <section className="platform-admin-section" aria-labelledby="workspace-billing-heading">
      <h2
        id="workspace-billing-heading"
        className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
      >
        {t("heading")}
      </h2>
      <p className="max-w-lg text-[length:var(--text-sm)] text-[var(--fg-3)]">
        {t("description")}
      </p>
      {formCard}
    </section>
  );
}
