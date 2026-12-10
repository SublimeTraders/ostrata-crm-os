"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";

import { createWebFormAction } from "@/app/[locale]/dashboard/(configure)/forms/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type ObjectOption = {
  id: string;
  name: string;
  apiName: string;
};

type CreateWebFormFormProps = {
  objects: ObjectOption[];
};

const CREATE_ERROR_KEYS: Record<string, string> = {
  "Name is required.": "name_required",
  "Could not verify target object.": "object_lookup_failed",
  "Target object not found in this workspace.": "object_not_found",
  "Could not create form.": "create_failed",
};

export function CreateWebFormForm({ objects }: CreateWebFormFormProps) {
  const router = useRouter();
  const t = useTranslations("configure.formsCreate");
  const [name, setName] = React.useState("");
  const [schemaId, setSchemaId] = React.useState(objects[0]?.id ?? "");
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    startTransition(async () => {
      const result = await createWebFormAction({ name, schemaId });
      if (!result.ok) {
        const errorKey = CREATE_ERROR_KEYS[result.error] ?? "unknown";
        setError(t(`errors.${errorKey}` as "errors.unknown"));
        return;
      }
      router.push(`/dashboard/forms/${result.id}`);
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex max-w-lg flex-col gap-[length:var(--space-4)] rounded-[length:var(--radius-lg)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-5)]"
    >
      <div className="flex flex-col gap-[length:var(--space-2)]">
        <Label htmlFor="form-name">{t("name")}</Label>
        <Input
          id="form-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={t("namePlaceholder")}
          required
          maxLength={200}
        />
      </div>

      <div className="flex flex-col gap-[length:var(--space-2)]">
        <Label htmlFor="form-object">{t("object")}</Label>
        <Select value={schemaId} onValueChange={setSchemaId} required>
          <SelectTrigger id="form-object">
            <SelectValue placeholder={t("objectPlaceholder")} />
          </SelectTrigger>
          <SelectContent>
            {objects.map((object) => (
              <SelectItem key={object.id} value={object.id}>
                {object.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-[length:var(--text-xs)] text-[var(--fg-3)]">{t("objectHint")}</p>
      </div>

      {error ? <p className="text-[length:var(--text-sm)] text-[var(--danger)]">{error}</p> : null}

      <div className="flex gap-[length:var(--space-3)]">
        <Button type="submit" disabled={pending || !schemaId}>
          {pending ? t("creating") : t("submit")}
        </Button>
      </div>
    </form>
  );
}
