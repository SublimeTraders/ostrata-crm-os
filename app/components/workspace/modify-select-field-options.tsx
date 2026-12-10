"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";

import { updateSelectFieldOptionsAction } from "@/app/[locale]/dashboard/(configure)/actions";
import { Button } from "@/components/ui/button";
import { InfoHint } from "@/components/ui/info-hint";
import { SelectFieldOptionsEditor } from "@/components/workspace/select-field-options-editor";
import { getSelectOptionsForField } from "@/lib/workspace/select-field";
import type { SelectFieldOption } from "@/lib/workspace/select-field";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";

type Props = {
  schemaId: string;
  field: SchemaFieldDefinition;
};

function optionsEqual(a: SelectFieldOption[], b: SelectFieldOption[]): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function ModifySelectFieldOptions({ schemaId, field }: Props) {
  const t = useTranslations("configure.picklistEditor");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const initial = React.useMemo(
    () => getSelectOptionsForField(field),
    [field],
  );

  const [options, setOptions] = React.useState<SelectFieldOption[]>(initial);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const fieldKey = `${field.apiName}\0${JSON.stringify(getSelectOptionsForField(field))}`;
  const [prevFieldKey, setPrevFieldKey] = React.useState(fieldKey);
  if (fieldKey !== prevFieldKey) {
    setPrevFieldKey(fieldKey);
    const nextOptions = getSelectOptionsForField(field);
    if (!optionsEqual(options, nextOptions)) setOptions(nextOptions);
    if (error !== null) setError(null);
  }

  const isDirty = !optionsEqual(options, initial);

  function picklistError(code: string): string {
    const key = `errors.${code}` as Parameters<typeof t>[0];
    return t.has(key) ? t(key) : t("errors.unknown");
  }

  return (
    <section className="platform-admin-section mt-[length:var(--space-8)] border-t border-[var(--border-1)] pt-[length:var(--space-8)]">
      <div className="flex flex-wrap items-center gap-[length:var(--space-2)]">
        <h2 className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
          {t("heading")}
        </h2>
        <InfoHint label={t("aboutOrder")}>
          <p className="font-medium text-[var(--fg-1)]">{t("displayOrderTitle")}</p>
          <p className="mt-[length:var(--space-2)]">{t("displayOrderBody1")}</p>
          <p className="mt-[length:var(--space-2)]">{t("displayOrderBody2")}</p>
          <p className="mt-[length:var(--space-2)]">{t("displayOrderBody3")}</p>
        </InfoHint>
      </div>

      <SelectFieldOptionsEditor
        key={`${schemaId}-${field.apiName}`}
        className="mt-[length:var(--space-5)]"
        options={options}
        onChange={setOptions}
        disabled={pending}
        allowReorder
      />

      {error ? (
        <p
          role="alert"
          className="mt-[length:var(--space-4)] text-[length:var(--text-sm)] text-[var(--danger)]"
        >
          {error}
        </p>
      ) : null}

      <div className="mt-[length:var(--space-5)] flex justify-end">
        <Button
          type="button"
          disabled={!isDirty || pending}
          onClick={() => {
            setError(null);
            startTransition(async () => {
              const result = await updateSelectFieldOptionsAction({
                schemaId,
                fieldApiName: field.apiName,
                options,
              });

              if (result.ok) {
                router.refresh();
                return;
              }

              setError(picklistError(result.error));
            });
          }}
        >
          {pending ? tCommon("saving") : t("save")}
        </Button>
      </div>
    </section>
  );
}
