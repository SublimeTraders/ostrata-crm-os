"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import {
  createRichTextBlock,
  filterRichTextSlashCommands,
  parseRichTextBlocks,
  serializeRichTextBlocks,
  type RichTextBlock,
  type RichTextBlockType,
} from "@/lib/dashboards/rich-text-blocks";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type DashboardRichTextEditorProps = {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
};

type SlashState = {
  blockId: string;
  query: string;
  index: number;
};

function placeholderForType(
  type: RichTextBlockType,
  t: ReturnType<typeof useTranslations<"Dashboards">>,
  fallback?: string,
): string {
  switch (type) {
    case "heading1":
      return t("richPlaceholderHeading1");
    case "heading2":
      return t("richPlaceholderHeading2");
    case "heading3":
      return t("richPlaceholderHeading3");
    case "info":
      return t("richPlaceholderInfo");
    case "bullet":
      return t("richPlaceholderBullet");
    default:
      return fallback ?? t("richTextSlashHint");
  }
}

export function DashboardRichTextEditor({
  value,
  onChange,
  placeholder,
}: DashboardRichTextEditorProps) {
  const t = useTranslations("Dashboards");
  const blocks = parseRichTextBlocks(value);
  const [slash, setSlash] = React.useState<SlashState | null>(null);
  const blockRefs = React.useRef(new Map<string, HTMLTextAreaElement>());

  function commit(next: RichTextBlock[]) {
    onChange(serializeRichTextBlocks(next));
  }

  function updateBlock(blockId: string, patch: Partial<RichTextBlock>) {
    commit(
      blocks.map((block) =>
        block.id === blockId ? { ...block, ...patch } : block,
      ),
    );
  }

  function focusBlock(blockId: string, cursorAtEnd = true) {
    requestAnimationFrame(() => {
      const el = blockRefs.current.get(blockId);
      if (!el) return;
      el.focus();
      const pos = cursorAtEnd ? el.value.length : 0;
      el.setSelectionRange(pos, pos);
    });
  }

  function applySlashCommand(blockId: string, type: RichTextBlockType) {
    commit(
      blocks.map((block) =>
        block.id === blockId ? { ...block, type, text: "" } : block,
      ),
    );
    setSlash(null);
    focusBlock(blockId);
  }

  function onBlockInput(blockId: string, text: string) {
    if (text.startsWith("/")) {
      setSlash({ blockId, query: text.slice(1), index: 0 });
    } else if (slash?.blockId === blockId) {
      setSlash(null);
    }
    updateBlock(blockId, { text });
  }

  function insertBlockAfter(
    blockId: string,
    type: RichTextBlockType = "paragraph",
  ) {
    const index = blocks.findIndex((block) => block.id === blockId);
    if (index < 0) return;
    const created = createRichTextBlock(type);
    commit([
      ...blocks.slice(0, index + 1),
      created,
      ...blocks.slice(index + 1),
    ]);
    focusBlock(created.id, false);
  }

  function removeBlock(blockId: string) {
    if (blocks.length <= 1) {
      commit([createRichTextBlock("paragraph")]);
      return;
    }
    const index = blocks.findIndex((block) => block.id === blockId);
    const next = blocks.filter((block) => block.id !== blockId);
    commit(next);
    const focusId = next[Math.max(0, index - 1)]?.id;
    if (focusId) focusBlock(focusId);
  }

  const slashCommands = slash
    ? filterRichTextSlashCommands(slash.query)
    : [];

  return (
    <div
      className="dashboard-builder__rich-editor"
      onClick={(event) => event.stopPropagation()}
    >
      <div className="dashboard-builder__rich-blocks">
        {blocks.map((block) => {
          const isSlashHost = slash?.blockId === block.id;
          return (
            <div
              key={block.id}
              className={cn(
                "dashboard-builder__rich-block",
                `dashboard-builder__rich-block--${block.type}`,
              )}
            >
              {block.type === "bullet" ? (
                <span className="dashboard-builder__rich-bullet" aria-hidden>
                  •
                </span>
              ) : null}
              {block.type === "info" ? (
                <span className="dashboard-builder__rich-info-label">
                  {t("richInfoLabel")}
                </span>
              ) : null}
              <textarea
                ref={(el) => {
                  if (el) blockRefs.current.set(block.id, el);
                  else blockRefs.current.delete(block.id);
                }}
                className="dashboard-builder__rich-input"
                rows={Math.max(1, Math.ceil((block.text.length || 1) / 52))}
                value={block.text}
                placeholder={placeholderForType(block.type, t, placeholder)}
                onChange={(event) => onBlockInput(block.id, event.target.value)}
                onKeyDown={(event) => {
                  if (isSlashHost && slash && slashCommands.length > 0) {
                    if (event.key === "ArrowDown") {
                      event.preventDefault();
                      setSlash({
                        ...slash,
                        index: (slash.index + 1) % slashCommands.length,
                      });
                      return;
                    }
                    if (event.key === "ArrowUp") {
                      event.preventDefault();
                      setSlash({
                        ...slash,
                        index:
                          (slash.index - 1 + slashCommands.length) %
                          slashCommands.length,
                      });
                      return;
                    }
                    if (event.key === "Enter" || event.key === "Tab") {
                      event.preventDefault();
                      const command = slashCommands[slash.index];
                      if (command) applySlashCommand(block.id, command.type);
                      return;
                    }
                    if (event.key === "Escape") {
                      event.preventDefault();
                      setSlash(null);
                      updateBlock(block.id, { text: "" });
                      return;
                    }
                  }

                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    if (isSlashHost) return;
                    insertBlockAfter(
                      block.id,
                      block.type === "bullet" ? "bullet" : "paragraph",
                    );
                    return;
                  }

                  if (
                    event.key === "Backspace" &&
                    block.text.length === 0 &&
                    blocks.length > 1
                  ) {
                    event.preventDefault();
                    removeBlock(block.id);
                  }
                }}
              />
              {isSlashHost && slash && slashCommands.length > 0 ? (
                <div className="dashboard-builder__rich-slash" role="listbox">
                  {slashCommands.map((command, index) => (
                    <button
                      key={command.type}
                      type="button"
                      role="option"
                      aria-selected={index === slash.index}
                      className={cn(
                        "dashboard-builder__rich-slash-item",
                        index === slash.index &&
                          "dashboard-builder__rich-slash-item--active",
                      )}
                      onMouseDown={(event) => {
                        event.preventDefault();
                        applySlashCommand(block.id, command.type);
                      }}
                    >
                      <span className="dashboard-builder__rich-slash-title">
                        {t(command.labelKey)}
                      </span>
                      <span className="dashboard-builder__rich-slash-desc">
                        {t(command.descriptionKey)}
                      </span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function DashboardRichTextView({ value }: { value: string }) {
  const t = useTranslations("Dashboards");
  const blocks = parseRichTextBlocks(value);
  const hasContent = blocks.some((block) => block.text.trim().length > 0);

  if (!hasContent) {
    return (
      <div className="dashboard-builder__placeholder">{t("richTextEmpty")}</div>
    );
  }

  return (
    <div className="dashboard-builder__rich-view">
      {blocks.map((block) => {
        if (!block.text.trim() && block.type === "paragraph") return null;
        if (block.type === "heading1") {
          return (
            <h3 key={block.id} className="dashboard-builder__rich-view-h1">
              {block.text}
            </h3>
          );
        }
        if (block.type === "heading2") {
          return (
            <h4 key={block.id} className="dashboard-builder__rich-view-h2">
              {block.text}
            </h4>
          );
        }
        if (block.type === "heading3") {
          return (
            <h5 key={block.id} className="dashboard-builder__rich-view-h3">
              {block.text}
            </h5>
          );
        }
        if (block.type === "info") {
          return (
            <aside key={block.id} className="dashboard-builder__rich-view-info">
              <strong>{t("richInfoLabel")}</strong>
              <p>{block.text}</p>
            </aside>
          );
        }
        if (block.type === "bullet") {
          return (
            <div key={block.id} className="dashboard-builder__rich-view-bullet">
              <span aria-hidden>•</span>
              <span>{block.text}</span>
            </div>
          );
        }
        return (
          <p key={block.id} className="dashboard-builder__rich-view-p">
            {block.text}
          </p>
        );
      })}
    </div>
  );
}

type WidgetDraftActionsProps = {
  dirty: boolean;
  onSave: () => void;
  onCancel: () => void;
};

export function WidgetDraftActions({
  dirty,
  onSave,
  onCancel,
}: WidgetDraftActionsProps) {
  const t = useTranslations("Dashboards");
  if (!dirty) return null;
  return (
    <div className="dashboard-builder__widget-draft-actions">
      <Button type="button" variant="outline" size="sm" onClick={onCancel}>
        {t("discardWidget")}
      </Button>
      <Button type="button" size="sm" onClick={onSave}>
        {t("saveWidget")}
      </Button>
    </div>
  );
}
