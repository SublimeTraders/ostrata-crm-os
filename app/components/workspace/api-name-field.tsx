"use client";

import { useTranslations } from "next-intl";
import * as React from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { normalizeApiNameInput, toApiName } from "@/lib/workspace/api-name";

type ApiNameFieldProps = {
  id: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  /** When set, auto-suggests an API name from this label until the user edits the field. */
  suggestFrom?: string;
  disabled?: boolean;
  hideLabel?: boolean;
  showHint?: boolean;
  /** Field API names are unique per object; object API names are unique per workspace. */
  uniquenessScope?: "object" | "workspace";
  inputRef?: React.Ref<HTMLInputElement>;
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
};

export function ApiNameField({
  id,
  label,
  value,
  onChange,
  suggestFrom,
  disabled,
  hideLabel = false,
  showHint = true,
  uniquenessScope = "object",
  inputRef,
  onKeyDown,
}: ApiNameFieldProps) {
  const t = useTranslations("configure.fieldEditor");
  const resolvedLabel = label ?? t("apiName");
  const hint =
    uniquenessScope === "workspace" ? t("apiNameHintWorkspace") : t("apiNameHintObject");
  const [touched, setTouched] = React.useState(false);
  const onChangeRef = React.useRef(onChange);
  onChangeRef.current = onChange;

  React.useEffect(() => {
    if (touched || suggestFrom === undefined) {
      return;
    }
    const suggested = toApiName(suggestFrom);
    if (!suggested || suggested === value) {
      return;
    }
    onChangeRef.current(suggested);
  }, [suggestFrom, touched, value]);

  return (
    <div className="flex flex-col gap-[length:var(--space-2)]">
      {hideLabel ? null : <Label htmlFor={id}>{resolvedLabel}</Label>}
      <Input
        ref={inputRef}
        id={id}
        value={value}
        onChange={(event) => {
          setTouched(true);
          onChange(normalizeApiNameInput(event.target.value));
        }}
        onKeyDown={onKeyDown}
        disabled={disabled}
        required
        maxLength={80}
        autoComplete="off"
        spellCheck={false}
        className="h-10 border-[var(--border-1)] bg-[var(--surface-2)] font-mono text-[length:var(--text-sm)]"
      />
      {showHint ? (
        <p className="text-[length:var(--text-xs)] text-[var(--fg-4)]">{hint}</p>
      ) : null}
    </div>
  );
}
