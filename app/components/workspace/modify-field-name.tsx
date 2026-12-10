"use client";

import { Pencil } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";

import { updateSchemaFieldNameAction } from "@/app/[locale]/dashboard/(configure)/actions";
import { SchemaDetailItem } from "@/components/workspace/schema-detail";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type EditableFieldNameDetailProps = {
  id: string;
  initialName: string;
  modifiable: boolean;
  onSave: (name: string) => Promise<{ ok: true } | { ok: false; error: string }>;
};

function EditableFieldNameDetail({
  id,
  initialName,
  modifiable,
  onSave,
}: EditableFieldNameDetailProps) {
  const t = useTranslations("configure.fieldEditor");
  const tCommon = useTranslations("common");
  const [editing, setEditing] = React.useState(false);
  const [name, setName] = React.useState(initialName);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [prevInitialName, setPrevInitialName] = React.useState(initialName);
  if (!editing && initialName !== prevInitialName) {
    setPrevInitialName(initialName);
    if (name !== initialName) setName(initialName);
  }

  React.useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  if (!modifiable) {
    return <SchemaDetailItem label={t("fieldLabel")} value={initialName} />;
  }

  const dirty = name.trim() !== initialName;
  const canSave = name.trim().length > 0 && dirty;

  function cancelEdit() {
    setName(initialName);
    setError(null);
    setEditing(false);
  }

  function fieldNameError(code: string): string {
    const key = `errors.fieldName.${code}` as Parameters<typeof t>[0];
    return t.has(key) ? t(key) : t("errors.fieldName.unknown");
  }

  return (
    <div>
      <dt className="flex items-center gap-[length:var(--space-2)]">
        <span className="text-[length:var(--text-xs)] font-medium text-[var(--fg-3)]">
          {t("fieldLabel")}
        </span>
        {!editing ? (
          <button
            type="button"
            aria-label={t("modifyFieldLabel")}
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
                const result = await onSave(name.trim());
                if (result.ok) {
                  setEditing(false);
                  return;
                }
                setError(fieldNameError(result.error));
              });
            }}
          >
            <Input
              id={id}
              ref={inputRef}
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={80}
              required
              className="h-10 border-[var(--border-1)] bg-[var(--surface-2)]"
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
          <p className="text-[length:var(--text-md)] text-[var(--fg-1)]">{initialName}</p>
        )}
      </dd>
    </div>
  );
}

type ModifyFieldNameFormProps = {
  schemaId: string;
  fieldApiName: string;
  initialName: string;
  modifiable?: boolean;
};

export function ModifyFieldNameForm({
  schemaId,
  fieldApiName,
  initialName,
  modifiable = true,
}: ModifyFieldNameFormProps) {
  const router = useRouter();

  return (
    <EditableFieldNameDetail
      id={`field-label-${schemaId}-${fieldApiName}`}
      initialName={initialName}
      modifiable={modifiable}
      onSave={async (name) => {
        const result = await updateSchemaFieldNameAction({ schemaId, fieldApiName, name });
        if (result.ok) {
          router.refresh();
          return { ok: true };
        }
        return { ok: false, error: result.error };
      }}
    />
  );
}
