"use client";

import { useTranslations } from "next-intl";
import * as React from "react";

import { updateSchemaFieldLayoutVisibilityAction } from "@/app/[locale]/dashboard/(configure)/actions";
import { InfoHint } from "@/components/ui/info-hint";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

type FieldLayoutVisibilityToggleProps = {
  schemaId: string;
  fieldApiName: string;
  fieldName: string;
  required: boolean;
  initialHiddenFromLayout: boolean;
  className?: string;
};

export function FieldLayoutVisibilityToggle({
  schemaId,
  fieldApiName,
  fieldName,
  required,
  initialHiddenFromLayout,
  className,
}: FieldLayoutVisibilityToggleProps) {
  const t = useTranslations("configure.fieldsPage.layoutVisibility");
  const [showInLayout, setShowInLayout] = React.useState(!initialHiddenFromLayout);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const [prevInitialHidden, setPrevInitialHidden] = React.useState(initialHiddenFromLayout);
  if (initialHiddenFromLayout !== prevInitialHidden) {
    setPrevInitialHidden(initialHiddenFromLayout);
    setShowInLayout(!initialHiddenFromLayout);
  }

  const disabled = required || pending;

  function handleCheckedChange(nextShowInLayout: boolean) {
    if (required) {
      return;
    }

    const previousShowInLayout = showInLayout;
    setShowInLayout(nextShowInLayout);
    setError(null);

    startTransition(async () => {
      const result = await updateSchemaFieldLayoutVisibilityAction({
        schemaId,
        fieldApiName,
        hiddenFromLayout: !nextShowInLayout,
      });

      if (!result.ok) {
        setShowInLayout(previousShowInLayout);
        if (result.error === "required_field_cannot_hide") {
          setError(t("errors.required_field_cannot_hide"));
        } else {
          setError(t("errors.unknown"));
        }
      }
    });
  }

  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <div className="flex items-center gap-2">
        <Switch
          checked={showInLayout}
          disabled={disabled}
          aria-label={t("toggleAria", { field: fieldName })}
          data-testid={`field-layout-visibility-${fieldApiName}`}
          onCheckedChange={handleCheckedChange}
          className="shrink-0 focus-visible:shadow-[var(--shadow-focus)] data-[state=checked]:bg-[var(--accent)]"
        />
        {required ? (
          <span data-testid="field-layout-visibility-required-hint">
            <InfoHint label={t("requiredHintLabel")}>{t("requiredHint")}</InfoHint>
          </span>
        ) : null}
      </div>
      {error ? (
        <p className="text-[length:var(--text-xs)] text-[var(--danger)]" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
