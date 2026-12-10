"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";

import {
  changeSchemaFieldTypeAction,
  deleteCustomObjectAction,
  deleteSchemaFieldAction,
} from "@/app/[locale]/dashboard/(configure)/actions";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { convertibleFieldTypes } from "@/lib/workspace/field-type-constraints";
import {
  FIELD_TYPE_LABELS,
  fieldTypeDisplay,
  isFieldType,
  type FieldType,
} from "@/lib/workspace/field-types";

type DangerZoneProps = {
  headingId: string;
  children: React.ReactNode;
};

function DangerZone({ headingId, children }: DangerZoneProps) {
  const t = useTranslations("configure.dangerZone");

  return (
    <section
      className="platform-admin-section border-t border-[var(--border-1)] pt-[length:var(--space-8)]"
      aria-labelledby={headingId}
    >
      <h2
        id={headingId}
        className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
      >
        {t("heading")}
      </h2>
      {children}
    </section>
  );
}

type DeleteSchemaFieldPanelProps = {
  schemaId: string;
  fieldApiName: string;
  fieldName: string;
  objectName: string;
};

export function DeleteSchemaFieldPanel({
  schemaId,
  fieldApiName,
  fieldName,
  objectName,
}: DeleteSchemaFieldPanelProps) {
  const router = useRouter();
  const t = useTranslations("configure.dangerZone.deleteField");
  const [confirming, setConfirming] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  function fieldErrorMessage(code: string): string {
    const key = code as "not_deletable" | "not_found" | "unauthorized" | "unknown";
    if (
      key === "not_deletable" ||
      key === "not_found" ||
      key === "unauthorized" ||
      key === "unknown"
    ) {
      return t(`errors.${key}`);
    }
    return t("errors.unknown");
  }

  return (
    <DangerZone headingId="delete-field-heading">
      {!confirming ? (
        <div className="mt-[length:var(--space-4)] flex flex-wrap items-center justify-between gap-[length:var(--space-4)]">
          <p className="max-w-[min(40ch,var(--measure))] text-[length:var(--text-sm)] text-[var(--fg-3)]">
            {t("description", { objectName })}
          </p>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={() => {
              setError(null);
              setConfirming(true);
            }}
          >
            {t("button")}
          </Button>
        </div>
      ) : (
        <div className="platform-admin-card mt-[length:var(--space-4)] flex flex-col gap-[length:var(--space-5)]">
          <p className="text-[length:var(--text-sm)] text-[var(--fg-2)]">
            {t.rich("confirm", {
              fieldName,
              objectName,
              strong: (chunks) => (
                <span className="font-medium text-[var(--fg-1)]">{chunks}</span>
              ),
            })}
          </p>

          {error ? <DangerAlert message={error} /> : null}

          <ConfirmActions
            pending={pending}
            onCancel={() => {
              setConfirming(false);
              setError(null);
            }}
            onConfirm={() => {
              setError(null);
              startTransition(async () => {
                const result = await deleteSchemaFieldAction({
                  schemaId,
                  fieldApiName,
                });

                if (result.ok) {
                  router.push(`/dashboard/objects/${schemaId}`);
                  router.refresh();
                  return;
                }

                setError(fieldErrorMessage(result.error));
              });
            }}
          />
        </div>
      )}
    </DangerZone>
  );
}

type DeleteCustomObjectPanelProps = {
  schemaId: string;
  objectName: string;
  recordCount: number;
};

export function DeleteCustomObjectPanel({
  schemaId,
  objectName,
  recordCount,
}: DeleteCustomObjectPanelProps) {
  const router = useRouter();
  const t = useTranslations("configure.dangerZone.deleteObject");
  const [confirming, setConfirming] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  const recordLabel =
    recordCount === 1
      ? t("recordOne")
      : t("recordsMany", { count: recordCount.toLocaleString() });

  function objectErrorMessage(code: string): string {
    const key = code as "not_deletable" | "not_found" | "unauthorized" | "unknown";
    if (
      key === "not_deletable" ||
      key === "not_found" ||
      key === "unauthorized" ||
      key === "unknown"
    ) {
      return t(`errors.${key}`);
    }
    return t("errors.unknown");
  }

  return (
    <DangerZone headingId="delete-object-heading">
      {!confirming ? (
        <div className="mt-[length:var(--space-4)] flex flex-wrap items-center justify-between gap-[length:var(--space-4)]">
          <p className="max-w-[min(44ch,var(--measure))] text-[length:var(--text-sm)] text-[var(--fg-3)]">
            {recordCount > 0
              ? t("description", { recordLabel })
              : t("descriptionNoRecords")}
          </p>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={() => {
              setError(null);
              setConfirming(true);
            }}
          >
            {t("button")}
          </Button>
        </div>
      ) : (
        <div className="platform-admin-card mt-[length:var(--space-4)] flex flex-col gap-[length:var(--space-5)]">
          <p className="text-[length:var(--text-sm)] text-[var(--fg-2)]">
            {t.rich("confirm", {
              objectName,
              recordLabel,
              strong: (chunks) => (
                <span className="font-medium text-[var(--fg-1)]">{chunks}</span>
              ),
            })}
          </p>

          {error ? <DangerAlert message={error} /> : null}

          <ConfirmActions
            pending={pending}
            onCancel={() => {
              setConfirming(false);
              setError(null);
            }}
            onConfirm={() => {
              setError(null);
              startTransition(async () => {
                const result = await deleteCustomObjectAction({ schemaId });

                if (result.ok) {
                  router.push("/dashboard/objects");
                  router.refresh();
                  return;
                }

                setError(objectErrorMessage(result.error));
              });
            }}
          />
        </div>
      )}
    </DangerZone>
  );
}

function DangerAlert({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--danger)_45%,var(--border-1))] bg-[color-mix(in_oklch,var(--danger)_10%,var(--surface-2))] px-[length:var(--space-3)] py-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--danger)]"
    >
      {message}
    </div>
  );
}

function ConfirmActions({
  pending,
  onCancel,
  onConfirm,
}: {
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const tCommon = useTranslations("common");
  const t = useTranslations("configure.dangerZone.deleteField");

  return (
    <div className="flex flex-wrap justify-end gap-[length:var(--space-3)]">
      <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={onCancel}>
        {tCommon("cancel")}
      </Button>
      <Button type="button" variant="destructive" size="sm" disabled={pending} onClick={onConfirm}>
        {pending ? t("deleting") : t("confirmDelete")}
      </Button>
    </div>
  );
}

type DeleteSchemaFieldRowButtonProps = {
  schemaId: string;
  fieldApiName: string;
  fieldName: string;
};

/** Inline delete control for field rows on the object detail table. */
export function DeleteSchemaFieldRowButton({
  schemaId,
  fieldApiName,
  fieldName,
}: DeleteSchemaFieldRowButtonProps) {
  const router = useRouter();
  const t = useTranslations("configure.dangerZone.deleteField");
  const tCommon = useTranslations("common");
  const [confirming, setConfirming] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  function fieldErrorMessage(code: string): string {
    const key = code as "not_deletable" | "not_found" | "unauthorized" | "unknown";
    if (
      key === "not_deletable" ||
      key === "not_found" ||
      key === "unauthorized" ||
      key === "unknown"
    ) {
      return t(`errors.${key}`);
    }
    return t("errors.unknown");
  }

  if (confirming) {
    return (
      <div className="flex flex-col items-end gap-[length:var(--space-2)]">
        {error ? (
          <span className="text-[length:var(--text-xs)] text-[var(--danger)]">{error}</span>
        ) : null}
        <div className="flex flex-wrap justify-end gap-[length:var(--space-2)]">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={pending}
            onClick={() => {
              setConfirming(false);
              setError(null);
            }}
          >
            {tCommon("cancel")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={pending}
            onClick={() => {
              setError(null);
              startTransition(async () => {
                const result = await deleteSchemaFieldAction({ schemaId, fieldApiName });
                if (result.ok) {
                  setConfirming(false);
                  router.refresh();
                  return;
                }
                setError(fieldErrorMessage(result.error));
              });
            }}
          >
            {pending ? t("deleting") : t("rowButton")}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="h-8 text-[length:var(--text-xs)] text-[var(--danger)] hover:bg-[color-mix(in_oklch,var(--danger)_12%,transparent)] hover:text-[var(--danger)]"
      onClick={() => {
        setError(null);
        setConfirming(true);
      }}
      aria-label={t("rowAria", { fieldName })}
    >
      {t("rowButton")}
    </Button>
  );
}

type ModifySchemaFieldTypeControlProps = {
  schemaId: string;
  fieldApiName: string;
  currentType: string;
  maxLength: number | null;
};

/** Dropdown to switch between allowed type pairs (text ↔ long text, phone ↔ number). */
export function ModifySchemaFieldTypeControl({
  schemaId,
  fieldApiName,
  currentType,
  maxLength,
}: ModifySchemaFieldTypeControlProps) {
  const router = useRouter();
  const t = useTranslations("configure.dangerZone.fieldType");
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  const options = convertibleFieldTypes(currentType);
  if (options.length === 0) {
    return (
      <span className="text-[length:var(--text-sm)] text-[var(--fg-2)]">
        {fieldTypeDisplay(currentType, maxLength)}
      </span>
    );
  }

  const selectValue = isFieldType(currentType)
    ? currentType
    : currentType === "text"
      ? "text_short"
      : currentType === "date" && options.includes("datetime")
        ? "datetime"
        : options[0];

  const selectOptions: FieldType[] = [
    ...(isFieldType(currentType) ? [currentType] : []),
    ...options,
  ].filter((type, index, all) => all.indexOf(type) === index);

  return (
    <div className="flex min-w-[10rem] flex-col gap-[length:var(--space-1)]">
      <Select
        value={selectValue}
        disabled={pending}
        onValueChange={(value) => {
          setError(null);
          startTransition(async () => {
            const result = await changeSchemaFieldTypeAction({
              schemaId,
              fieldApiName,
              newType: value as FieldType,
            });
            if (result.ok) {
              router.refresh();
              return;
            }
            setError(t("updateError"));
          });
        }}
      >
        <SelectTrigger className="h-8 text-[length:var(--text-xs)]">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {selectOptions.map((type) => (
            <SelectItem key={type} value={type}>
              {FIELD_TYPE_LABELS[type]}
              {defaultMaxLabel(type)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {error ? <span className="text-[length:var(--text-2xs)] text-[var(--danger)]">{error}</span> : null}
    </div>
  );
}

function defaultMaxLabel(type: FieldType): string {
  if (type === "text_short") {
    return " · max 120";
  }
  if (type === "text_long") {
    return " · max 3000";
  }
  return "";
}
