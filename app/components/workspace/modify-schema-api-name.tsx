"use client";

import { Pencil } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";

import {
  updateCustomObjectApiNameAction,
  updateSchemaFieldApiNameAction,
} from "@/app/[locale]/dashboard/(configure)/actions";
import { ApiNameField } from "@/components/workspace/api-name-field";
import { SchemaDetailItem } from "@/components/workspace/schema-detail";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { isValidApiName } from "@/lib/workspace/api-name";

type EditableApiNameDetailProps = {
  id: string;
  initialApiName: string;
  modifiable: boolean;
  uniquenessScope: "object" | "workspace";
  onSave: (apiName: string) => Promise<{ ok: true } | { ok: false; error: string }>;
};

function EditableApiNameDetail({
  id,
  initialApiName,
  modifiable,
  uniquenessScope,
  onSave,
}: EditableApiNameDetailProps) {
  const t = useTranslations("configure.fieldEditor");
  const tCommon = useTranslations("common");
  const [editing, setEditing] = React.useState(false);
  const [apiName, setApiName] = React.useState(initialApiName);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [prevInitialApiName, setPrevInitialApiName] = React.useState(initialApiName);
  if (!editing && initialApiName !== prevInitialApiName) {
    setPrevInitialApiName(initialApiName);
    if (apiName !== initialApiName) setApiName(initialApiName);
  }

  React.useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  function apiNameError(code: string): string {
    if (code === "duplicate_api_name") {
      return uniquenessScope === "workspace"
        ? t("errors.apiName.duplicate_api_name_workspace")
        : t("errors.apiName.duplicate_api_name_object");
    }
    const key = `errors.apiName.${code}` as Parameters<typeof t>[0];
    return t.has(key) ? t(key) : t("errors.apiName.unknown");
  }

  if (!modifiable) {
    return <SchemaDetailItem label={t("apiName")} value={initialApiName} mono />;
  }

  const dirty = apiName !== initialApiName;
  const canSave = isValidApiName(apiName) && dirty;

  function cancelEdit() {
    setApiName(initialApiName);
    setError(null);
    setEditing(false);
  }

  return (
    <div>
      <dt className="flex items-center gap-[length:var(--space-2)]">
        <span className="text-[length:var(--text-xs)] font-medium text-[var(--fg-3)]">
          {t("apiName")}
        </span>
        {!editing ? (
          <button
            type="button"
            aria-label={t("modifyApiName")}
            onClick={() => {
              setError(null);
              setEditing(true);
            }}
            className={cn(
              "inline-flex size-6 items-center justify-center rounded-[length:var(--radius-xs)]",
              "text-[var(--fg-3)] transition-colors duration-[length:var(--dur-fast)]",
              "hover:bg-[var(--surface-3)] hover:text-[var(--fg-1)]",
              "focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
            )}
          >
            <Pencil className="size-3.5" aria-hidden />
          </button>
        ) : null}
      </dt>
      <dd className="mt-[length:var(--space-2)]">
        {editing ? (
          <form
            className="flex flex-col gap-[length:var(--space-4)]"
            onSubmit={(event) => {
              event.preventDefault();
              if (!canSave) {
                return;
              }
              setError(null);
              startTransition(async () => {
                const result = await onSave(apiName);
                if (result.ok) {
                  setEditing(false);
                  setApiName(apiName);
                  return;
                }
                setError(apiNameError(result.error));
              });
            }}
          >
            <ApiNameField
              id={id}
              value={apiName}
              onChange={setApiName}
              hideLabel
              showHint
              uniquenessScope={uniquenessScope}
              inputRef={inputRef}
            />
            {error ? (
              <p role="alert" className="text-[length:var(--text-sm)] text-[var(--danger)]">
                {error}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-[length:var(--space-3)]">
              <Button type="submit" size="sm" disabled={pending || !canSave}>
                {pending ? tCommon("saving") : tCommon("save")}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={pending}
                onClick={cancelEdit}
              >
                {tCommon("cancel")}
              </Button>
            </div>
          </form>
        ) : (
          <p className="font-mono text-[length:var(--text-sm)] text-[var(--fg-1)]">{apiName}</p>
        )}
      </dd>
    </div>
  );
}

type ModifyObjectApiNameFormProps = {
  schemaId: string;
  initialApiName: string;
};

export function ModifyObjectApiNameForm({ schemaId, initialApiName }: ModifyObjectApiNameFormProps) {
  const router = useRouter();

  return (
    <EditableApiNameDetail
      id={`object-api-name-${schemaId}`}
      initialApiName={initialApiName}
      modifiable
      uniquenessScope="workspace"
      onSave={async (apiName) => {
        const result = await updateCustomObjectApiNameAction({ schemaId, apiName });
        if (result.ok) {
          router.refresh();
          return { ok: true };
        }
        return { ok: false, error: result.error };
      }}
    />
  );
}

type ModifyFieldApiNameFormProps = {
  schemaId: string;
  fieldApiName: string;
  initialApiName: string;
  modifiable: boolean;
};

export function ModifyFieldApiNameForm({
  schemaId,
  fieldApiName,
  initialApiName,
  modifiable,
}: ModifyFieldApiNameFormProps) {
  const router = useRouter();

  return (
    <EditableApiNameDetail
      id={`field-api-name-${schemaId}-${fieldApiName}`}
      initialApiName={initialApiName}
      modifiable={modifiable}
      uniquenessScope="object"
      onSave={async (apiName) => {
        const result = await updateSchemaFieldApiNameAction({
          schemaId,
          fieldApiName,
          apiName,
        });
        if (result.ok) {
          if (result.apiName !== fieldApiName) {
            router.replace(`/dashboard/fields/${schemaId}/${result.apiName}`);
          }
          router.refresh();
          return { ok: true };
        }
        return { ok: false, error: result.error };
      }}
    />
  );
}
