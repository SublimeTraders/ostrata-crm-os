"use client";

import { useLocale, useTranslations } from "next-intl";
import * as React from "react";

import { updatePersonalSettingsAction } from "@/app/[locale]/dashboard/(configure)/members/actions";
import { usePathname, useRouter } from "@/i18n/navigation";
import { InterfaceLanguageSelect } from "@/components/workspace/interface-language-select";
import { PasswordStrengthIndicator } from "@/components/workspace/password-strength-indicator";
import { PersonalMemberAvatarField } from "@/components/workspace/personal-member-avatar-field";
import { TimezoneSelect } from "@/components/workspace/timezone-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AppLocale } from "@/i18n/config";
import { switchAppLocale } from "@/lib/i18n/switch-app-locale-client";
import { cn } from "@/lib/utils";

type PersonalSettingsFormProps = {
  email: string;
  savedLocale: AppLocale | null;
  firstName: string;
  lastName: string;
  phone: string;
  timezone: string;
  displayName: string;
  avatarUrl: string | null;
  hasOAuthPicture?: boolean;
  canChangePassword?: boolean;
  className?: string;
  onSaved?: () => void;
};

export function PersonalSettingsForm({
  email,
  savedLocale,
  firstName: initialFirstName,
  lastName: initialLastName,
  phone: initialPhone,
  timezone: initialTimezone,
  displayName,
  avatarUrl,
  hasOAuthPicture = false,
  canChangePassword = false,
  className,
  onSaved,
}: PersonalSettingsFormProps) {
  const t = useTranslations("personalSettings");
  const router = useRouter();
  const pathname = usePathname();
  const activeLocale = useLocale() as AppLocale;
  const savedPreference = savedLocale ?? activeLocale;
  const [localeTouched, setLocaleTouched] = React.useState(false);
  const [firstName, setFirstName] = React.useState(initialFirstName);
  const [lastName, setLastName] = React.useState(initialLastName);
  const [phone, setPhone] = React.useState(initialPhone);
  const [timezone, setTimezone] = React.useState(() => {
    if (initialTimezone) return initialTimezone;
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    } catch {
      return "";
    }
  });
  const [interfaceLocale, setInterfaceLocale] = React.useState<AppLocale>(savedPreference);
  const [nextEmail, setNextEmail] = React.useState(email);
  const personalPropsKey = `${initialFirstName}\0${initialLastName}\0${initialPhone}\0${initialTimezone}\0${email}`;
  const [prevPersonalPropsKey, setPrevPersonalPropsKey] = React.useState(personalPropsKey);
  if (personalPropsKey !== prevPersonalPropsKey) {
    setPrevPersonalPropsKey(personalPropsKey);
    if (firstName !== initialFirstName) setFirstName(initialFirstName);
    if (lastName !== initialLastName) setLastName(initialLastName);
    if (phone !== initialPhone) setPhone(initialPhone);
    if (nextEmail !== email) setNextEmail(email);
    if (initialTimezone && timezone !== initialTimezone) setTimezone(initialTimezone);
  }
  if (!localeTouched && interfaceLocale !== savedPreference) {
    setInterfaceLocale(savedPreference);
  }
  const handleInterfaceLocaleChange = React.useCallback((nextLocale: AppLocale) => {
    setLocaleTouched(true);
    setInterfaceLocale(nextLocale);
  }, []);
  const [currentPassword, setCurrentPassword] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [passwordConfirmation, setPasswordConfirmation] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  const errorMessage = React.useCallback(
    (code: string) => {
      const key = `errors.${code}` as
        | "errors.invalid_name"
        | "errors.invalid_email"
        | "errors.email_taken"
        | "errors.invalid_password"
        | "errors.invalid_current_password"
        | "errors.missing_current_password"
        | "errors.username_taken"
        | "errors.invalid_timezone"
        | "errors.not_found"
        | "errors.unknown";
      try {
        return t(key);
      } catch {
        return t("errors.unknown");
      }
    },
    [t],
  );

  return (
    <form
      className={cn("flex w-full flex-col gap-[length:var(--space-6)]", className)}
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        setSuccess(null);

        if (canChangePassword && password) {
          if (!currentPassword) {
            setError(errorMessage("missing_current_password"));
            return;
          }
          if (password !== passwordConfirmation) {
            setError(t("passwordMismatch"));
            return;
          }
        }

        startTransition(async () => {
          const localeChanged = interfaceLocale !== activeLocale;
          const result = await updatePersonalSettingsAction({
            firstName,
            lastName,
            phone: phone || undefined,
            timezone: timezone || undefined,
            email: nextEmail,
            currentPassword: canChangePassword && password ? currentPassword : undefined,
            password: canChangePassword && password ? password : undefined,
            locale: interfaceLocale,
          });
          if (!result.ok) {
            setError(errorMessage(result.error));
            return;
          }
          setCurrentPassword("");
          setPassword("");
          setPasswordConfirmation("");

          if (localeChanged) {
            setLocaleTouched(false);
            switchAppLocale(interfaceLocale, activeLocale, pathname, router);
            onSaved?.();
            return;
          }

          setLocaleTouched(false);
          setSuccess(nextEmail !== email ? t("savedEmailPending") : t("saved"));
          router.refresh();
          onSaved?.();
        });
      }}
    >
      {error ? (
        <div
          role="alert"
          className="rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--danger)_45%,var(--border-1))] px-3 py-3 text-sm text-[var(--danger)]"
        >
          {error}
        </div>
      ) : null}
      {success ? (
        <div
          role="status"
          className="rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--accent)_35%,var(--border-1))] px-3 py-3 text-sm text-[var(--fg-1)]"
        >
          {success}
        </div>
      ) : null}
      <PersonalMemberAvatarField
        displayName={displayName}
        initialAvatarUrl={avatarUrl}
        hasOAuthPicture={hasOAuthPicture}
      />
      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <Label htmlFor="personal-first-name">{t("firstName")}</Label>
          <Input
            id="personal-first-name"
            value={firstName}
            onChange={(event) => setFirstName(event.target.value)}
            required
            className="mt-2 h-10"
          />
        </div>
        <div>
          <Label htmlFor="personal-last-name">{t("lastName")}</Label>
          <Input
            id="personal-last-name"
            value={lastName}
            onChange={(event) => setLastName(event.target.value)}
            required
            className="mt-2 h-10"
          />
        </div>
      </div>
      <div>
        <Label htmlFor="personal-phone">{t("phoneOptional")}</Label>
        <Input
          id="personal-phone"
          type="tel"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          className="mt-2 h-10"
        />
      </div>
      <div>
        <TimezoneSelect
          id="personal-timezone"
          value={timezone}
          onChange={setTimezone}
          disabled={pending}
          label={t("timezone")}
        />
      </div>
      <div>
        <InterfaceLanguageSelect
          value={interfaceLocale}
          onChange={handleInterfaceLocaleChange}
          disabled={pending}
        />
      </div>
      <div>
        <Label htmlFor="personal-email">{t("email")}</Label>
        <Input
          id="personal-email"
          type="email"
          value={nextEmail}
          onChange={(event) => setNextEmail(event.target.value)}
          required
          className="mt-2 h-10"
        />
        <p className="mt-1 text-xs text-[var(--fg-4)]">{t("emailConfirmHint")}</p>
      </div>
      {canChangePassword ? (
        <div className="flex flex-col gap-[length:var(--space-5)]">
          <div>
            <Label htmlFor="personal-current-password">{t("currentPassword")}</Label>
            <Input
              id="personal-current-password"
              type="password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              autoComplete="current-password"
              className="mt-2 h-10"
            />
          </div>
          <div className="grid gap-6 sm:grid-cols-2">
            <div>
              <Label htmlFor="personal-password">{t("newPassword")}</Label>
              <Input
                id="personal-password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                minLength={8}
                autoComplete="new-password"
                className="mt-2 h-10"
              />
              <PasswordStrengthIndicator password={password} className="mt-2" />
            </div>
            <div>
              <Label htmlFor="personal-password-confirmation">{t("confirmNewPassword")}</Label>
              <Input
                id="personal-password-confirmation"
                type="password"
                value={passwordConfirmation}
                onChange={(event) => setPasswordConfirmation(event.target.value)}
                minLength={8}
                autoComplete="new-password"
                className="mt-2 h-10"
              />
            </div>
          </div>
        </div>
      ) : null}
      <Button type="submit" disabled={pending}>
        {pending ? t("saving") : t("saveChanges")}
      </Button>
    </form>
  );
}
