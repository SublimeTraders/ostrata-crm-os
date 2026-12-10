"use client";

import { ArrowUp, Square } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";

import { PilotSlashMenu, type PilotSlashMenuItem } from "@/components/operations/pilot-slash-menu";
import { Button } from "@/components/ui/button";
import { filterSlashCommands } from "@/lib/operations/slash-commands";
import type { SlashCommand } from "@/lib/operations/types";
import type { AppLocale } from "@/i18n/config";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { cn } from "@/lib/utils";

type Props = {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  onStop?: () => void;
  isLoading?: boolean;
  disabled?: boolean;
  placeholder?: string;
  objectSchemas?: CustomObjectSchemaListItem[];
  onSlashMenuOpenChange?: (open: boolean) => void;
};

type SlashContext =
  | { mode: "command"; query: string }
  | { mode: "object"; command: string; query: string };

function slashQuery(value: string): string | null {
  const match = value.match(/(?:^|\s)\/([\w-]*)$/);
  return match ? match[1] : null;
}

const OBJECT_ARG_COMMANDS = new Set(["create", "list", "find", "report", "update"]);

function slashContext(value: string): SlashContext | null {
  const commandQuery = slashQuery(value);
  if (commandQuery !== null) {
    return { mode: "command", query: commandQuery };
  }

  const argMatch = value.match(/(?:^|\s)\/([\w-]+)\s+([^\n]*)$/);
  if (!argMatch) {
    return null;
  }

  const command = argMatch[1]!.toLowerCase();
  if (!OBJECT_ARG_COMMANDS.has(command)) {
    return null;
  }

  return {
    mode: "object",
    command,
    query: argMatch[2]!.trim(),
  };
}

function normalize(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function PilotComposer({
  value,
  onChange,
  onSend,
  onStop,
  isLoading = false,
  disabled = false,
  placeholder,
  objectSchemas = [],
  onSlashMenuOpenChange,
}: Props) {
  const locale = useLocale() as AppLocale;
  const t = useTranslations("operations");
  const resolvedPlaceholder = placeholder ?? t("composerPlaceholder");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const hintId = useId();
  const context = slashContext(value);
  const commandItems =
    context?.mode === "command"
      ? filterSlashCommands(context.query, locale).map((command): PilotSlashMenuItem & { command: SlashCommand } => ({
          id: command.id,
          title: command.label,
          subtitle: `/${command.name}`,
          description: command.description,
          command,
        }))
      : [];
  const objectItems =
    context?.mode === "object"
      ? objectSchemas
          .map((schema) => {
            const query = normalize(context.query);
            const name = normalize(schema.name);
            const apiName = normalize(schema.apiName);
            const starts = query.length > 0 && (name.startsWith(query) || apiName.startsWith(query));
            const includes =
              query.length > 0 && !starts && (name.includes(query) || apiName.includes(query));
            if (query && !starts && !includes) {
              return null;
            }
            return {
              id: schema.id,
              title: schema.name,
              subtitle: `/${context.command}`,
              description: `Object · ${schema.apiName}`,
              objectName: schema.name,
              score: starts ? 2 : includes ? 1 : 0,
            } satisfies PilotSlashMenuItem & { objectName: string; score: number };
          })
          .filter((item): item is NonNullable<typeof item> => item !== null)
          .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title))
          .slice(0, 8)
      : [];
  const items = context?.mode === "object" ? objectItems : commandItems;
  const [highlighted, setHighlighted] = useState(0);
  const [slashMenuSuppressed, setSlashMenuSuppressed] = useState(false);
  const highlightResetKey = `${context?.mode ?? ""}:${items.length}`;
  const [prevHighlightResetKey, setPrevHighlightResetKey] = useState(highlightResetKey);
  if (highlightResetKey !== prevHighlightResetKey) {
    setPrevHighlightResetKey(highlightResetKey);
    if (highlighted !== 0) setHighlighted(0);
  }
  const activeIndex = items.length === 0 ? 0 : Math.min(highlighted, items.length - 1);
  const menuOpen =
    context !== null && !disabled && !isLoading && !slashMenuSuppressed && items.length > 0;

  useEffect(() => {
    onSlashMenuOpenChange?.(menuOpen);
  }, [menuOpen, onSlashMenuOpenChange]);

  useEffect(() => {
    return () => {
      onSlashMenuOpenChange?.(false);
    };
  }, [onSlashMenuOpenChange]);

  const resize = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, []);

  useEffect(() => {
    resize();
  }, [value, resize]);

  function insertCommand(command: SlashCommand) {
    const next = value.replace(/(?:^|\s)\/[\w-]*$/, `/${command.name} `);
    onChange(next);
    setHighlighted(0);
    setSlashMenuSuppressed(!OBJECT_ARG_COMMANDS.has(command.name));
    requestAnimationFrame(() => textareaRef.current?.focus());
  }

  function insertObjectName(objectName: string) {
    const next = value.replace(/((?:^|\s)\/[\w-]+\s+)[^\n]*$/, `$1${objectName} `);
    onChange(next);
    setHighlighted(0);
    setSlashMenuSuppressed(true);
    requestAnimationFrame(() => textareaRef.current?.focus());
  }

  function acceptHighlightedItem() {
    const selected = items[activeIndex];
    if (!selected) {
      return;
    }
    if ("command" in selected) {
      insertCommand(selected.command);
    } else {
      insertObjectName(selected.objectName);
    }
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (menuOpen) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setHighlighted((i) => (i + 1) % items.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlighted((i) => (i - 1 + items.length) % items.length);
        return;
      }
      if (e.key === "Tab" && !e.shiftKey) {
        e.preventDefault();
        acceptHighlightedItem();
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setSlashMenuSuppressed(true);
        return;
      }
    }

    if (e.key === "Escape" && isLoading) {
      e.preventDefault();
      onStop?.();
      return;
    }

    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (isLoading) {
        onStop?.();
      } else if (value.trim()) {
        onSend();
      }
    }
  }

  const canSend = !isLoading && value.trim().length > 0 && !disabled;

  return (
    <div className={cn("pilot-composer-wrap", menuOpen && "pilot-composer-wrap--menu-open")}>
      {menuOpen ? (
        <PilotSlashMenu
          items={items}
          activeIndex={activeIndex}
          onHighlight={setHighlighted}
          onSelect={(item) => {
            const selected = items.find((candidate) => candidate.id === item.id);
            if (!selected) {
              return;
            }
            if ("command" in selected) {
              insertCommand(selected.command);
            } else {
              insertObjectName(selected.objectName);
            }
          }}
        />
      ) : null}

      <div
        className={cn(
          "pilot-composer",
          disabled && !isLoading && "pilot-composer--disabled",
        )}
      >
        <span className="pilot-composer-prefix" aria-hidden="true">
          /
        </span>

        <textarea
          ref={textareaRef}
          rows={1}
          value={value}
          disabled={disabled && !isLoading}
          aria-describedby={hintId}
          placeholder={resolvedPlaceholder}
          className="pilot-composer-input"
          onChange={(e) => {
            const next = e.target.value;
            const openingMenu = slashQuery(next) !== null && slashQuery(value) === null;
            if (openingMenu) {
              setHighlighted(0);
              setSlashMenuSuppressed(false);
            } else {
              setSlashMenuSuppressed(false);
            }
            onChange(next);
          }}
          onKeyDown={handleKeyDown}
        />

        {isLoading ? (
          <Button
            type="button"
            size="icon"
            variant="secondary"
            className="pilot-composer-send pilot-composer-stop shrink-0"
            aria-label={t("stopResponse")}
            onClick={() => onStop?.()}
          >
            <Square className="size-3.5 fill-current" strokeWidth={0} />
          </Button>
        ) : (
          <Button
            type="button"
            size="icon"
            className="pilot-composer-send shrink-0"
            disabled={!canSend}
            aria-label={t("sendMessage")}
            onClick={onSend}
          >
            <ArrowUp className="size-4" strokeWidth={2} />
          </Button>
        )}
      </div>

      <p id={hintId} className="pilot-composer-hint">
        {isLoading ? (
          <>
            <kbd className="pilot-kbd">Enter</kbd> {t("hintStop")} · {t("hintPilotResponding")}
          </>
        ) : menuOpen ? (
          <>
            <kbd className="pilot-kbd">Tab</kbd> {t("hintTabAccept")} · <kbd className="pilot-kbd">↑</kbd>
            <kbd className="pilot-kbd">↓</kbd> {t("hintNavigate")} · <kbd className="pilot-kbd">Enter</kbd>{" "}
            {t("hintEnterSend")} · <kbd className="pilot-kbd">Esc</kbd> {t("hintClose")}
          </>
        ) : (
          <>
            <kbd className="pilot-kbd">Enter</kbd> {t("hintEnterSend")} · <kbd className="pilot-kbd">Shift</kbd>
            +<kbd className="pilot-kbd">Enter</kbd> {t("hintShiftEnter")} · <kbd className="pilot-kbd">/</kbd>{" "}
            {t("hintCommands")}
          </>
        )}
      </p>
    </div>
  );
}
