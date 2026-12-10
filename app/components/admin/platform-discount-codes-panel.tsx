"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";

import {
  createDiscountCodeAction,
  updateDiscountCodeAction,
} from "@/app/[locale]/admin/discount-codes/actions";
import {
  DeleteDiscountCodeDialog,
  type DeleteDiscountCodeDialogTarget,
} from "@/components/admin/delete-discount-code-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type {
  DiscountCodeListItem,
  DiscountDuration,
  DiscountEligibility,
  DiscountYearlyMode,
} from "@/lib/billing/discount-codes";
import { discountCodePricingUrl } from "@/lib/billing/discount-code-links";
import { cn } from "@/lib/utils";
import {
  ROW_ACTIONS_MENU_DANGER_ITEM_CLASS,
  ROW_ACTIONS_MENU_ITEM_CLASS,
  RowActionsMenu,
} from "@/components/workspace/row-actions-menu";

type PlatformDiscountCodesPanelProps = {
  codes: DiscountCodeListItem[];
  platformYearlyDiscountPercent: number;
  siteOrigin: string;
};

function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatWhen(iso: string, locale: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function durationLabel(
  t: ReturnType<typeof useTranslations<"admin">>,
  duration: DiscountDuration,
  months: number | null,
): string {
  if (duration === "once") return t("discountCodeDurationOnce");
  if (duration === "forever") return t("discountCodeDurationForever");
  return `${t("discountCodeDurationRepeating")} (${months ?? "?"})`;
}

function eligibilityLabel(
  t: ReturnType<typeof useTranslations<"admin">>,
  eligibility: DiscountEligibility,
): string {
  if (eligibility === "new") return t("discountCodeEligibilityNew");
  if (eligibility === "existing") return t("discountCodeEligibilityExisting");
  return t("discountCodeEligibilityBoth");
}

function matchesSearch(
  row: DiscountCodeListItem,
  query: string,
  t: ReturnType<typeof useTranslations<"admin">>,
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const haystack = [
    row.code,
    String(row.percentOff),
    durationLabel(t, row.duration, row.durationInMonths),
    eligibilityLabel(t, row.eligibility),
    row.createdByLabel ?? "",
    row.internalNote ?? "",
    row.active ? "active" : "inactive",
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(q);
}

export function PlatformDiscountCodesPanel({
  codes,
  platformYearlyDiscountPercent,
  siteOrigin,
}: PlatformDiscountCodesPanelProps) {
  const t = useTranslations("admin");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const [copiedUrl, setCopiedUrl] = React.useState<string | null>(null);
  const formRef = React.useRef<HTMLElement>(null);
  const listRef = React.useRef<HTMLElement>(null);
  const [search, setSearch] = React.useState("");
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] =
    React.useState<DeleteDiscountCodeDialogTarget | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  const [code, setCode] = React.useState("");
  const [percentOff, setPercentOff] = React.useState("20");
  const [duration, setDuration] = React.useState<DiscountDuration>("once");
  const [durationMonths, setDurationMonths] = React.useState("3");
  const [eligibility, setEligibility] = React.useState<DiscountEligibility>("both");
  const [yearlyMode, setYearlyMode] =
    React.useState<DiscountYearlyMode>("stack_platform");
  const [yearlyDiscountPercent, setYearlyDiscountPercent] = React.useState(
    String(platformYearlyDiscountPercent),
  );
  const [active, setActive] = React.useState(true);
  const [startsAt, setStartsAt] = React.useState("");
  const [endsAt, setEndsAt] = React.useState("");
  const [maxRedemptions, setMaxRedemptions] = React.useState("");
  const [internalNote, setInternalNote] = React.useState("");

  React.useLayoutEffect(() => {
    const form = formRef.current;
    const list = listRef.current;
    if (!form || !list || typeof ResizeObserver === "undefined") {
      return;
    }
    const sync = () => {
      const height = Math.ceil(form.getBoundingClientRect().height);
      list.style.maxHeight = `${height}px`;
      list.style.height = `${height}px`;
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(form);
    return () => ro.disconnect();
  }, [editingId, duration, yearlyMode, error, success]);

  const filteredCodes = React.useMemo(
    () => codes.filter((row) => matchesSearch(row, search, t)),
    [codes, search, t],
  );

  function resetCreateForm() {
    setCode("");
    setPercentOff("20");
    setDuration("once");
    setDurationMonths("3");
    setEligibility("both");
    setYearlyMode("stack_platform");
    setYearlyDiscountPercent(String(platformYearlyDiscountPercent));
    setActive(true);
    setStartsAt("");
    setEndsAt("");
    setMaxRedemptions("");
    setInternalNote("");
    setEditingId(null);
  }

  function loadForEdit(row: DiscountCodeListItem) {
    setEditingId(row.id);
    setCode(row.code);
    setPercentOff(String(row.percentOff));
    setDuration(row.duration);
    setDurationMonths(String(row.durationInMonths ?? 3));
    setEligibility(row.eligibility);
    setYearlyMode(row.yearlyMode);
    setYearlyDiscountPercent(
      String(row.yearlyDiscountPercent ?? platformYearlyDiscountPercent),
    );
    setActive(row.active);
    setStartsAt(toDatetimeLocalValue(row.startsAt));
    setEndsAt(toDatetimeLocalValue(row.endsAt));
    setMaxRedemptions(row.maxRedemptions != null ? String(row.maxRedemptions) : "");
    setInternalNote(row.internalNote ?? "");
    setError(null);
    setSuccess(null);
  }

  async function copyPromoUrl(codeValue: string, linkLocale: "en" | "fr") {
    const url = discountCodePricingUrl(codeValue, linkLocale, siteOrigin);
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(`${linkLocale}:${url}`);
      window.setTimeout(() => setCopiedUrl(null), 2000);
    } catch {
      setError(t("discountCodeCopyFailed"));
    }
  }

  const previewCodeUrlEn = discountCodePricingUrl(code, "en", siteOrigin);
  const previewCodeUrlFr = discountCodePricingUrl(code, "fr", siteOrigin);

  return (
    <div className="flex flex-col gap-[length:var(--space-6)]">
      <DeleteDiscountCodeDialog
        target={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onDeleted={() => {
          if (deleteTarget && editingId === deleteTarget.id) {
            resetCreateForm();
          }
          window.location.reload();
        }}
      />
      <p className="max-w-[60ch] text-[length:var(--text-xs)] text-[var(--fg-3)]">
        {t("discountCodeMonthlyOnlyNote")}
      </p>

      <div className="grid items-start gap-[length:var(--space-6)] lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        <section
          ref={formRef}
          aria-labelledby="discount-form-heading"
          className="rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] px-[length:var(--space-6)] py-[length:var(--space-5)]"
        >
          <h3
            id="discount-form-heading"
            className="text-[length:var(--text-sm)] font-semibold text-[var(--fg-1)]"
          >
            {editingId ? t("discountCodeEditHeading") : t("discountCodeCreateHeading")}
          </h3>
          {editingId ? (
            <p className="mt-[length:var(--space-1)] text-[length:var(--text-xs)] text-[var(--fg-3)]">
              {t("discountCodeEditHint")}
            </p>
          ) : null}

          <form
            className="mt-[length:var(--space-5)] flex flex-col gap-[length:var(--space-4)]"
            onSubmit={(e) => {
              e.preventDefault();
              setError(null);
              setSuccess(null);
              startTransition(async () => {
                if (editingId) {
                  const result = await updateDiscountCodeAction({
                    id: editingId,
                    code,
                    percentOff: Number(percentOff),
                    duration,
                    durationInMonths:
                      duration === "repeating" ? Number(durationMonths) : null,
                    eligibility,
                    yearlyMode,
                    yearlyDiscountPercent:
                      yearlyMode === "stack_custom"
                        ? Number(yearlyDiscountPercent)
                        : null,
                    active,
                    startsAt: startsAt || null,
                    endsAt: endsAt || null,
                    maxRedemptions: maxRedemptions ? Number(maxRedemptions) : null,
                    internalNote: internalNote || null,
                  });
                  if (!result.ok) {
                    setError(result.error);
                    return;
                  }
                  setSuccess(t("discountCodeUpdated"));
                  window.location.reload();
                  return;
                }

                const result = await createDiscountCodeAction({
                  code,
                  percentOff: Number(percentOff),
                  duration,
                  durationInMonths:
                    duration === "repeating" ? Number(durationMonths) : null,
                  eligibility,
                  yearlyMode,
                  yearlyDiscountPercent:
                    yearlyMode === "stack_custom"
                      ? Number(yearlyDiscountPercent)
                      : null,
                  active,
                  startsAt: startsAt || null,
                  endsAt: endsAt || null,
                  maxRedemptions: maxRedemptions ? Number(maxRedemptions) : null,
                  internalNote: internalNote || null,
                });
                if (!result.ok) {
                  setError(result.error);
                  return;
                }
                setSuccess(t("discountCodeCreated"));
                resetCreateForm();
                window.location.reload();
              });
            }}
          >
            <div className="grid gap-[length:var(--space-4)] sm:grid-cols-2">
              <div className="flex min-w-0 flex-col gap-[length:var(--space-2)]">
                <Label htmlFor="discount-code">{t("discountCodeFieldCode")}</Label>
                <Input
                  id="discount-code"
                  value={code}
                  disabled={pending}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  autoComplete="off"
                  required
                />
              </div>
              <div className="flex min-w-0 flex-col gap-[length:var(--space-2)]">
                <Label htmlFor="discount-percent">{t("discountCodeFieldPercent")}</Label>
                <Input
                  id="discount-percent"
                  type="number"
                  min={1}
                  max={100}
                  value={percentOff}
                  disabled={pending}
                  onChange={(e) => setPercentOff(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid gap-[length:var(--space-4)] sm:grid-cols-2">
              <div className="flex min-w-0 flex-col gap-[length:var(--space-2)]">
                <Label htmlFor="discount-duration">{t("discountCodeFieldDuration")}</Label>
                <select
                  id="discount-duration"
                  className="h-9 w-full min-w-0 rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] px-3 text-[length:var(--text-sm)] text-[var(--fg-1)] disabled:opacity-50"
                  value={duration}
                  disabled={pending}
                  onChange={(e) => setDuration(e.target.value as DiscountDuration)}
                >
                  <option value="once">{t("discountCodeDurationOnce")}</option>
                  <option value="forever">{t("discountCodeDurationForever")}</option>
                  <option value="repeating">{t("discountCodeDurationRepeating")}</option>
                </select>
              </div>
              <div className="flex min-w-0 flex-col gap-[length:var(--space-2)]">
                <Label htmlFor="discount-eligibility">{t("discountCodeFieldEligibility")}</Label>
                <select
                  id="discount-eligibility"
                  className="h-9 w-full min-w-0 rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] px-3 text-[length:var(--text-sm)] text-[var(--fg-1)] disabled:opacity-50"
                  value={eligibility}
                  disabled={pending}
                  onChange={(e) => setEligibility(e.target.value as DiscountEligibility)}
                >
                  <option value="both">{t("discountCodeEligibilityBoth")}</option>
                  <option value="new">{t("discountCodeEligibilityNew")}</option>
                  <option value="existing">{t("discountCodeEligibilityExisting")}</option>
                </select>
              </div>
            </div>

            {duration === "repeating" ? (
              <div className="grid gap-[length:var(--space-4)] sm:grid-cols-2">
                <div className="flex min-w-0 flex-col gap-[length:var(--space-2)]">
                  <Label htmlFor="discount-months">{t("discountCodeFieldDurationMonths")}</Label>
                  <Input
                    id="discount-months"
                    type="number"
                    min={1}
                    max={36}
                    value={durationMonths}
                    disabled={pending}
                    onChange={(e) => setDurationMonths(e.target.value)}
                    required
                  />
                </div>
              </div>
            ) : null}

            <fieldset className="flex flex-col gap-[length:var(--space-3)]">
              <legend className="text-[length:var(--text-sm)] font-medium text-[var(--fg-1)]">
                {t("discountCodeFieldYearlyMode")}
              </legend>
              <p className="text-[length:var(--text-2xs)] text-[var(--fg-3)]">
                {t("discountCodeYearlyModeHint")}
              </p>
              <div className="flex flex-col gap-[length:var(--space-2)]">
                {(
                  [
                    ["stack_platform", "discountCodeYearlyModePlatform"],
                    ["stack_custom", "discountCodeYearlyModeCustom"],
                    ["promo_only", "discountCodeYearlyModePromoOnly"],
                  ] as const
                ).map(([value, labelKey]) => (
                  <label
                    key={value}
                    className="flex cursor-pointer items-start gap-[length:var(--space-2)] text-[length:var(--text-sm)] text-[var(--fg-2)]"
                  >
                    <input
                      type="radio"
                      name="discount-yearly-mode"
                      className="mt-1"
                      checked={yearlyMode === value}
                      disabled={pending}
                      onChange={() => {
                        setYearlyMode(value);
                        if (value === "stack_custom") {
                          setYearlyDiscountPercent(String(platformYearlyDiscountPercent));
                        }
                      }}
                    />
                    <span>{t(labelKey)}</span>
                  </label>
                ))}
              </div>
              {yearlyMode === "stack_custom" ? (
                <div className="flex min-w-0 flex-col gap-[length:var(--space-2)] sm:max-w-[12rem]">
                  <Label htmlFor="discount-yearly-percent">
                    {t("discountCodeFieldYearlyPercent")}
                  </Label>
                  <Input
                    id="discount-yearly-percent"
                    type="number"
                    min={0}
                    max={90}
                    value={yearlyDiscountPercent}
                    disabled={pending}
                    onChange={(e) => setYearlyDiscountPercent(e.target.value)}
                    required
                  />
                  <p className="text-[length:var(--text-2xs)] text-[var(--fg-3)]">
                    {t("discountCodeYearlyPercentHint", {
                      platform: platformYearlyDiscountPercent,
                    })}
                  </p>
                </div>
              ) : null}
            </fieldset>

            <div className="grid gap-[length:var(--space-4)] sm:grid-cols-2">
              <div className="flex min-w-0 flex-col gap-[length:var(--space-2)]">
                <Label htmlFor="discount-starts">{t("discountCodeFieldStartsAt")}</Label>
                <Input
                  id="discount-starts"
                  type="datetime-local"
                  value={startsAt}
                  disabled={pending}
                  onChange={(e) => setStartsAt(e.target.value)}
                />
              </div>
              <div className="flex min-w-0 flex-col gap-[length:var(--space-2)]">
                <Label htmlFor="discount-ends">{t("discountCodeFieldEndsAt")}</Label>
                <Input
                  id="discount-ends"
                  type="datetime-local"
                  value={endsAt}
                  disabled={pending}
                  onChange={(e) => setEndsAt(e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-[length:var(--space-4)] sm:grid-cols-2">
              <div className="flex min-w-0 flex-col gap-[length:var(--space-2)]">
                <Label htmlFor="discount-max">{t("discountCodeFieldMaxRedemptions")}</Label>
                <Input
                  id="discount-max"
                  type="number"
                  min={1}
                  value={maxRedemptions}
                  disabled={pending}
                  onChange={(e) => setMaxRedemptions(e.target.value)}
                />
              </div>
              <div className="flex min-w-0 flex-col gap-[length:var(--space-2)]">
                <Label htmlFor="discount-active">{t("discountCodeFieldActive")}</Label>
                <div className="flex h-9 items-center">
                  <Switch
                    id="discount-active"
                    checked={active}
                    disabled={pending}
                    onCheckedChange={setActive}
                  />
                </div>
              </div>
            </div>

            <div className="flex min-w-0 flex-col gap-[length:var(--space-2)]">
              <Label htmlFor="discount-note">{t("discountCodeFieldNote")}</Label>
              <Input
                id="discount-note"
                value={internalNote}
                disabled={pending}
                onChange={(e) => setInternalNote(e.target.value)}
              />
            </div>

            {previewCodeUrlEn && previewCodeUrlFr ? (
              <div className="flex flex-col gap-[length:var(--space-2)] rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] px-[length:var(--space-3)] py-[length:var(--space-3)]">
                <p className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
                  {t("discountCodeShareLinkHeading")}
                </p>
                <p className="text-[length:var(--text-2xs)] text-[var(--fg-3)]">
                  {t("discountCodeShareLinkHint")}
                </p>
                <div className="flex flex-col gap-[length:var(--space-2)]">
                  <div className="flex min-w-0 items-center gap-[length:var(--space-2)]">
                    <code className="min-w-0 flex-1 truncate font-mono text-[length:var(--text-2xs)] text-[var(--fg-2)]">
                      {previewCodeUrlEn}
                    </code>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={pending}
                      onClick={() => void copyPromoUrl(code, "en")}
                    >
                      {copiedUrl === `en:${previewCodeUrlEn}`
                        ? t("discountCodeCopied")
                        : t("discountCodeCopyEn")}
                    </Button>
                  </div>
                  <div className="flex min-w-0 items-center gap-[length:var(--space-2)]">
                    <code className="min-w-0 flex-1 truncate font-mono text-[length:var(--text-2xs)] text-[var(--fg-2)]">
                      {previewCodeUrlFr}
                    </code>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={pending}
                      onClick={() => void copyPromoUrl(code, "fr")}
                    >
                      {copiedUrl === `fr:${previewCodeUrlFr}`
                        ? t("discountCodeCopied")
                        : t("discountCodeCopyFr")}
                    </Button>
                  </div>
                </div>
              </div>
            ) : null}

            {error ? (
              <p className="text-[length:var(--text-xs)] text-destructive" role="alert">
                {error}
              </p>
            ) : null}
            {success ? (
              <p className="text-[length:var(--text-xs)] text-[var(--success)]" role="status">
                {success}
              </p>
            ) : null}

            <div className="flex flex-wrap gap-[length:var(--space-3)]">
              <Button type="submit" disabled={pending}>
                {pending
                  ? t("discountCodeSaving")
                  : editingId
                    ? t("discountCodeSave")
                    : t("discountCodeCreate")}
              </Button>
              {editingId ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={pending}
                  onClick={() => {
                    resetCreateForm();
                    setError(null);
                    setSuccess(null);
                  }}
                >
                  {t("discountCodeCancel")}
                </Button>
              ) : null}
            </div>
          </form>
        </section>

        <section
          ref={listRef}
          aria-labelledby="discount-list-heading"
          className="flex min-h-0 flex-col overflow-hidden rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] lg:min-h-[20rem]"
        >
          <div className="shrink-0 border-b border-[var(--border-1)] px-[length:var(--space-4)] py-[length:var(--space-3)]">
            <div className="flex flex-wrap items-center justify-between gap-[length:var(--space-3)]">
              <h3
                id="discount-list-heading"
                className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
              >
                {t("discountCodesListHeading")}
              </h3>
              <p className="font-mono text-[length:var(--text-2xs)] tabular-nums text-[var(--fg-4)]">
                {filteredCodes.length}/{codes.length}
              </p>
            </div>
            <Label htmlFor="discount-code-search" className="sr-only">
              {t("discountCodeSearchLabel")}
            </Label>
            <Input
              id="discount-code-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("discountCodeSearchPlaceholder")}
              className="mt-[length:var(--space-3)]"
              autoComplete="off"
            />
          </div>

          <div className="min-h-0 flex-1 overflow-auto">
            {codes.length === 0 ? (
              <p className="px-[length:var(--space-4)] py-[length:var(--space-5)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
                {t("discountCodeEmpty")}
              </p>
            ) : filteredCodes.length === 0 ? (
              <p className="px-[length:var(--space-4)] py-[length:var(--space-5)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
                {t("discountCodeSearchNoResults")}
              </p>
            ) : (
              <table className="w-full min-w-[40rem] border-collapse text-left text-[length:var(--text-sm)]">
                <thead className="sticky top-0 z-10 bg-[var(--surface-2)] text-[length:var(--text-2xs)] uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
                  <tr>
                    <th className="px-3 py-2 font-semibold">{t("discountCodeColCode")}</th>
                    <th className="px-3 py-2 font-semibold">{t("discountCodeColPercent")}</th>
                    <th className="px-3 py-2 font-semibold">{t("discountCodeColDuration")}</th>
                    <th className="px-3 py-2 font-semibold">{t("discountCodeColEligibility")}</th>
                    <th className="px-3 py-2 font-semibold">{t("discountCodeColActive")}</th>
                    <th className="px-3 py-2 font-semibold">{t("discountCodeColCreatedBy")}</th>
                    <th className="px-3 py-2 font-semibold">{t("discountCodeColCreatedAt")}</th>
                    <th className="px-3 py-2 font-semibold">{t("discountCodeColUses")}</th>
                    <th className="px-3 py-2 font-semibold" />
                  </tr>
                </thead>
                <tbody>
                  {filteredCodes.map((row) => (
                    <tr
                      key={row.id}
                      className={cn(
                        "border-t border-[var(--border-1)]",
                        editingId === row.id && "bg-[var(--accent-soft)]",
                      )}
                    >
                      <td className="px-3 py-2 font-mono font-medium text-[var(--fg-1)]">
                        {row.code}
                      </td>
                      <td className="px-3 py-2 tabular-nums">{row.percentOff}%</td>
                      <td className="px-3 py-2 text-[var(--fg-2)]">
                        {durationLabel(t, row.duration, row.durationInMonths)}
                      </td>
                      <td className="px-3 py-2 text-[var(--fg-2)]">
                        {eligibilityLabel(t, row.eligibility)}
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={cn(
                            "rounded-[length:var(--radius-xs)] px-1.5 py-px font-mono text-[length:var(--text-2xs)] uppercase",
                            row.active
                              ? "bg-[color-mix(in_oklch,var(--success)_14%,transparent)] text-[var(--success)]"
                              : "bg-[var(--surface-3)] text-[var(--fg-3)]",
                          )}
                        >
                          {row.active
                            ? t("discountCodeStatusActive")
                            : t("discountCodeStatusInactive")}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-[var(--fg-2)]">
                        {row.createdByLabel ?? "—"}
                      </td>
                      <td className="px-3 py-2 font-mono text-[length:var(--text-xs)] text-[var(--fg-3)]">
                        {formatWhen(row.createdAt, locale)}
                      </td>
                      <td className="px-3 py-2 tabular-nums font-medium">
                        {row.redemptionCount}
                      </td>
                      <td className="px-3 py-2">
                        <RowActionsMenu
                          ariaLabel={tCommon("actionsFor", { name: row.code })}
                          disabled={pending || Boolean(deleteTarget)}
                          menuHeight={160}
                        >
                          {(closeMenu) => (
                            <>
                              <button
                                type="button"
                                role="menuitem"
                                className={ROW_ACTIONS_MENU_ITEM_CLASS}
                                onClick={() => {
                                  closeMenu();
                                  loadForEdit(row);
                                }}
                              >
                                {t("discountCodeEdit")}
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                className={ROW_ACTIONS_MENU_ITEM_CLASS}
                                onClick={() => {
                                  closeMenu();
                                  void copyPromoUrl(row.code, "en");
                                }}
                              >
                                {t("discountCodeCopyEn")}
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                className={ROW_ACTIONS_MENU_ITEM_CLASS}
                                onClick={() => {
                                  closeMenu();
                                  void copyPromoUrl(row.code, "fr");
                                }}
                              >
                                {t("discountCodeCopyFr")}
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                className={ROW_ACTIONS_MENU_DANGER_ITEM_CLASS}
                                onClick={() => {
                                  closeMenu();
                                  setDeleteTarget({
                                    id: row.id,
                                    code: row.code,
                                    redemptionCount: row.redemptionCount,
                                  });
                                }}
                              >
                                {t("discountCodeDelete")}
                              </button>
                            </>
                          )}
                        </RowActionsMenu>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
