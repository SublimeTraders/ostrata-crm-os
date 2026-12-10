"use client";

import { Pencil } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";

import { updateCustomObjectNameAction } from "@/app/[locale]/dashboard/(configure)/actions";
import { SchemaDetailItem } from "@/components/workspace/schema-detail";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const ERROR_MESSAGES: Record<string, string> = {
  invalid_name: "Enter an object name.",
  duplicate_name: "An object with that name already exists in this workspace.",
  not_modifiable: "This object name cannot be changed.",
  not_found: "Not found.",
  unknown: "Could not save. Try again.",
};

type EditableObjectNameDetailProps = {
  id: string;
  initialName: string;
  modifiable: boolean;
  onSave: (name: string) => Promise<{ ok: true } | { ok: false; error: string }>;
};

function EditableObjectNameDetail({
  id,
  initialName,
  modifiable,
  onSave,
}: EditableObjectNameDetailProps) {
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
    return <SchemaDetailItem label="Name" value={initialName} />;
  }

  const dirty = name.trim() !== initialName;
  const canSave = name.trim().length > 0 && dirty;

  function cancelEdit() {
    setName(initialName);
    setError(null);
    setEditing(false);
  }

  return (
    <div>
      <dt className="flex items-center gap-[length:var(--space-2)]">
        <span className="text-[length:var(--text-xs)] font-medium text-[var(--fg-3)]">Name</span>
        {!editing ? (
          <button
            type="button"
            aria-label="Modify object name"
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
                  setName(name.trim());
                  return;
                }
                setError(ERROR_MESSAGES[result.error] ?? ERROR_MESSAGES.unknown);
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
                {pending ? "Saving…" : "Save"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={pending}
                onClick={cancelEdit}
              >
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <p className="text-[length:var(--text-md)] text-[var(--fg-1)]">{name}</p>
        )}
      </dd>
    </div>
  );
}

type ModifyObjectNameFormProps = {
  schemaId: string;
  initialName: string;
  modifiable?: boolean;
};

export function ModifyObjectNameForm({
  schemaId,
  initialName,
  modifiable = true,
}: ModifyObjectNameFormProps) {
  const router = useRouter();

  return (
    <EditableObjectNameDetail
      id={`object-name-${schemaId}`}
      initialName={initialName}
      modifiable={modifiable}
      onSave={async (name) => {
        const result = await updateCustomObjectNameAction({ schemaId, name });
        if (result.ok) {
          router.refresh();
          return { ok: true };
        }
        return { ok: false, error: result.error };
      }}
    />
  );
}
