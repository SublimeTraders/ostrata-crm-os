"use client";

import { useEffect, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Columns3, LayoutList } from "lucide-react";

import {
  createStandardViewAction,
  listSchemaPicklistFieldsAction,
} from "@/app/[locale]/dashboard/views/standard-actions";
import { StandardViewIcon } from "@/components/standard-views/standard-view-icon";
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
import { Switch } from "@/components/ui/switch";
import {
  STANDARD_VIEW_COLOR_OPTIONS,
  STANDARD_VIEW_ICON_OPTIONS,
  type StandardViewType,
} from "@/lib/standard-views/types";
import { cn } from "@/lib/utils";

type SchemaOption = { id: string; name: string; apiName: string };

export function StandardViewCreateDialog({
  schemas,
  existingSchemaIds,
  onClose,
  onCreated,
}: {
  schemas: SchemaOption[];
  existingSchemaIds: Set<string>;
  onClose: () => void;
  onCreated: (viewId: string) => void;
}) {
  const t = useTranslations("views.standard");
  const available = schemas.filter((s) => !existingSchemaIds.has(s.id));
  const [schemaId, setSchemaId] = useState(available[0]?.id ?? "");
  const [title, setTitle] = useState(available[0]?.name ?? "");
  const [viewType, setViewType] = useState<StandardViewType>("list");
  const [kanbanField, setKanbanField] = useState("");
  const [showInOperations, setShowInOperations] = useState(false);
  const [icon, setIcon] = useState<string>(STANDARD_VIEW_ICON_OPTIONS[0]);
  const [color, setColor] = useState<string>(STANDARD_VIEW_COLOR_OPTIONS[0]);
  const [picklists, setPicklists] = useState<Array<{ apiName: string; name: string }>>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!schemaId || viewType !== "kanban") {
      setPicklists([]);
      return;
    }
    let cancelled = false;
    void listSchemaPicklistFieldsAction(schemaId).then((result) => {
      if (cancelled || !result.ok) return;
      setPicklists(result.fields);
      setKanbanField((current) => current || result.fields[0]?.apiName || "");
    });
    return () => {
      cancelled = true;
    };
  }, [schemaId, viewType]);

  function submit() {
    startTransition(async () => {
      setError(null);
      if (!schemaId) {
        setError(t("objectNameRequired"));
        return;
      }

      const result = await createStandardViewAction({
        schemaId,
        title: title.trim(),
        viewType,
        kanbanFieldApiName: viewType === "kanban" ? kanbanField || null : null,
        showInOperations,
        icon,
        color,
        categoryId: null,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onCreated(result.viewId);
    });
  }

  const fieldClass =
    "mt-1.5 border-[var(--border-1)] bg-[var(--surface-2)] text-[var(--fg-1)]";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[oklch(0.08_0.01_240/0.55)] p-4">
      <div
        className="flex w-full max-w-lg flex-col overflow-hidden rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] text-[var(--fg-1)] shadow-[var(--shadow-3)]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sv-create-title"
      >
        <div className="space-y-[length:var(--space-4)] p-[length:var(--space-5)] pb-0">
          <h2
            id="sv-create-title"
            className="text-[length:var(--text-lg)] font-semibold tracking-[var(--tracking-snug)]"
          >
            {t("createTitle")}
          </h2>

          {available.length === 0 ? (
            <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">{t("noObjectsLeft")}</p>
          ) : (
            <div className="grid grid-cols-1 gap-[length:var(--space-3)] sm:grid-cols-2">
              <div className="min-w-0">
                <Label htmlFor="sv-create-object">{t("object")}</Label>
                <Select
                  value={schemaId}
                  onValueChange={(id) => {
                    setSchemaId(id);
                    const schema = schemas.find((s) => s.id === id);
                    if (schema) setTitle(schema.name);
                    setKanbanField("");
                  }}
                >
                  <SelectTrigger id="sv-create-object" className={cn("mt-1.5 h-9", fieldClass)}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {available.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="min-w-0">
                <Label htmlFor="sv-create-title-input">{t("titleLabel")}</Label>
                <Input
                  id="sv-create-title-input"
                  className={fieldClass}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>
            </div>
          )}

          <div>
            <Label>{t("viewType")}</Label>
            <div
              className="mt-1.5 flex rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-2)] p-0.5"
              role="group"
              aria-label={t("viewType")}
            >
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className={cn(
                  "flex-1 gap-1.5",
                  viewType === "list"
                    ? "border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--fg-1)] hover:bg-[var(--accent-soft)] hover:text-[var(--fg-1)]"
                    : "text-[var(--fg-3)] hover:text-[var(--fg-1)]",
                )}
                aria-pressed={viewType === "list"}
                onClick={() => setViewType("list")}
              >
                <LayoutList className="size-4" aria-hidden />
                {t("list")}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className={cn(
                  "flex-1 gap-1.5",
                  viewType === "kanban"
                    ? "border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--fg-1)] hover:bg-[var(--accent-soft)] hover:text-[var(--fg-1)]"
                    : "text-[var(--fg-3)] hover:text-[var(--fg-1)]",
                )}
                aria-pressed={viewType === "kanban"}
                onClick={() => setViewType("kanban")}
              >
                <Columns3 className="size-4" aria-hidden />
                {t("kanban")}
              </Button>
            </div>
          </div>

          {viewType === "kanban" ? (
            <div>
              <Label htmlFor="sv-create-kanban">{t("kanbanField")}</Label>
              <Select value={kanbanField || undefined} onValueChange={setKanbanField}>
                <SelectTrigger id="sv-create-kanban" className={cn("mt-1.5 h-9", fieldClass)}>
                  <SelectValue placeholder={t("selectField")} />
                </SelectTrigger>
                <SelectContent>
                  {picklists.map((p) => (
                    <SelectItem key={p.apiName} value={p.apiName}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}

          <div className="flex items-center justify-between gap-3 rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-2)] px-3 py-2.5">
            <Label htmlFor="sv-create-ops" className="cursor-pointer text-[length:var(--text-sm)] text-[var(--fg-2)]">
              {t("showInOperations")}
            </Label>
            <Switch
              id="sv-create-ops"
              checked={showInOperations}
              onCheckedChange={setShowInOperations}
            />
          </div>

          <div>
            <Label>{t("icon")}</Label>
            <div className="mt-1.5 grid grid-cols-10 gap-1">
              {STANDARD_VIEW_ICON_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  className={cn(
                    "flex size-7 items-center justify-center rounded-[length:var(--radius-sm)] border text-[var(--fg-2)] transition-colors",
                    icon === opt
                      ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--fg-1)]"
                      : "border-[var(--border-1)] bg-[var(--surface-2)] hover:bg-[var(--surface-3)]",
                  )}
                  onClick={() => setIcon(opt)}
                  aria-label={opt}
                  aria-pressed={icon === opt}
                >
                  <StandardViewIcon name={opt} className="size-3.5" />
                </button>
              ))}
            </div>
          </div>

          <div>
            <Label>{t("color")}</Label>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {STANDARD_VIEW_COLOR_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  className={cn(
                    "size-7 rounded-full border-2",
                    color === opt ? "border-[var(--fg-1)]" : "border-transparent",
                  )}
                  style={{ backgroundColor: opt }}
                  onClick={() => setColor(opt)}
                  aria-label={opt}
                  aria-pressed={color === opt}
                />
              ))}
            </div>
          </div>

          {error ? (
            <p className="text-[length:var(--text-sm)] text-[var(--danger)]" role="alert">
              {error}
            </p>
          ) : null}
        </div>

        <div className="mt-[length:var(--space-4)] flex shrink-0 justify-end gap-2 border-t border-[var(--border-1)] bg-[var(--surface-1)] px-[length:var(--space-5)] py-[length:var(--space-4)]">
          <Button type="button" variant="outline" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button
            type="button"
            onClick={submit}
            disabled={
              pending ||
              !schemaId ||
              available.length === 0 ||
              (viewType === "kanban" && !kanbanField)
            }
          >
            {t("create")}
          </Button>
        </div>
      </div>
    </div>
  );
}
