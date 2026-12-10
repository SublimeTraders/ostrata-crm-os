"use client";

import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import StarterKit from "@tiptap/starter-kit";
import { List, ListOrdered } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import "@/app/blog-editor.css";
import { BlogEditorMediaProvider } from "@/components/admin/blog/blog-editor-media-context";
import {
  BlogImage,
  ImagePlaceholder,
} from "@/components/admin/blog/blog-tiptap-image-extensions";
import { createBlogSlashCommands } from "@/components/admin/blog/blog-slash-commands";
import { Column, Columns } from "@/lib/blog/tiptap-extensions";
import { clonePlainJson, markdownInlineToTipTap } from "@/lib/blog/render-body";
import type { BlogTipTapDoc } from "@/lib/blog/types";
import { cn } from "@/lib/utils";

type BlogTipTapEditorProps = {
  value: BlogTipTapDoc;
  onChange: (value: BlogTipTapDoc) => void;
  onUploadImage?: (file: File) => Promise<{ url: string; alt?: string } | null>;
  onGenerateAiImage?: (
    prompt: string,
  ) => Promise<{ url: string; alt?: string } | null>;
  onRewriteSelection?: (
    selectedText: string,
    instructions: string,
  ) => Promise<string | null>;
  onRemoveInlineImage?: (src: string) => Promise<boolean>;
  className?: string;
  disabled?: boolean;
};

type BubbleMode = "format" | "link" | "rewrite";

function BubbleButton({
  label,
  icon,
  active,
  disabled,
  onClick,
  title,
}: {
  label: string;
  icon?: ReactNode;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  title?: string;
}) {
  return (
    <button
      type="button"
      title={title ?? label}
      aria-label={title ?? label}
      disabled={disabled}
      className={cn("blog-bubble-tool", active && "is-active")}
      onClick={onClick}
    >
      {icon ?? label}
    </button>
  );
}

function SelectionBubble({
  editor,
  disabled,
  onRewriteSelection,
}: {
  editor: Editor;
  disabled?: boolean;
  onRewriteSelection?: (
    selectedText: string,
    instructions: string,
  ) => Promise<string | null>;
}) {
  const [mode, setMode] = useState<BubbleMode>("format");
  const [href, setHref] = useState("https://");
  const [rewriteInstructions, setRewriteInstructions] = useState("");
  const [rewriteBusy, setRewriteBusy] = useState(false);
  const [rewriteError, setRewriteError] = useState<string | null>(null);
  const [savedSelection, setSavedSelection] = useState<{ from: number; to: number } | null>(
    null,
  );
  const [savedText, setSavedText] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const rewriteRef = useRef<HTMLTextAreaElement>(null);
  const modeRef = useRef<BubbleMode>("format");
  modeRef.current = mode;

  useEffect(() => {
    if (mode !== "link") return;
    const id = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(id);
  }, [mode]);

  useEffect(() => {
    if (mode !== "rewrite") return;
    const id = window.requestAnimationFrame(() => rewriteRef.current?.focus());
    return () => window.cancelAnimationFrame(id);
  }, [mode]);

  function applyLink() {
    const next = href.trim();
    if (!next) return;
    editor.chain().focus().extendMarkRange("link").setLink({ href: next }).run();
    setMode("format");
  }

  function cancelOverlay() {
    setMode("format");
    setRewriteError(null);
    setRewriteInstructions("");
    editor.chain().focus().run();
  }

  async function applyRewrite() {
    if (!onRewriteSelection || !savedSelection) return;
    const instructions = rewriteInstructions.trim();
    if (!instructions) {
      setRewriteError("Add instructions for the rewrite.");
      return;
    }
    setRewriteBusy(true);
    setRewriteError(null);
    const rewritten = await onRewriteSelection(savedText, instructions);
    setRewriteBusy(false);
    if (!rewritten?.trim()) {
      setRewriteError("Rewrite failed. Try again.");
      return;
    }
    const inline = markdownInlineToTipTap(rewritten.trim());
    editor
      .chain()
      .focus()
      .setTextSelection(savedSelection)
      .deleteSelection()
      .insertContent(inline)
      .run();
    setMode("format");
    setRewriteInstructions("");
    setSavedSelection(null);
    setSavedText("");
  }

  return (
    <BubbleMenu
      editor={editor}
      options={{ placement: "top", offset: 8 }}
      shouldShow={({ editor: ed, state }) => {
        if (disabled) return false;
        if (modeRef.current !== "format") return true;
        const { empty } = state.selection;
        if (empty) return false;
        if (ed.isActive("image") || ed.isActive("imagePlaceholder")) return false;
        return ed.isEditable && !ed.isActive("codeBlock");
      }}
      className={cn(
        "blog-bubble-menu",
        mode === "link" && "blog-bubble-menu--link",
        mode === "rewrite" && "blog-bubble-menu--rewrite",
      )}
    >
      {mode === "link" ? (
        <>
          <input
            ref={inputRef}
            type="url"
            className="blog-bubble-link-input"
            value={href}
            placeholder="https://"
            aria-label="Link URL"
            onChange={(e) => setHref(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyLink();
              }
              if (e.key === "Escape") {
                e.preventDefault();
                cancelOverlay();
              }
            }}
          />
          <BubbleButton label="Apply" title="Apply link" onClick={applyLink} />
          <BubbleButton label="Cancel" title="Cancel" onClick={cancelOverlay} />
        </>
      ) : null}

      {mode === "rewrite" ? (
        <div className="blog-bubble-rewrite">
          <p className="blog-bubble-rewrite-hint">
            Rewrite selected text
            {savedText ? ` (“${savedText.slice(0, 48)}${savedText.length > 48 ? "…" : ""}”)` : ""}
          </p>
          <textarea
            ref={rewriteRef}
            className="blog-bubble-rewrite-input"
            value={rewriteInstructions}
            disabled={rewriteBusy}
            rows={3}
            placeholder="e.g. Make this more concrete, remove jargon, fix the claim about pricing…"
            aria-label="Rewrite instructions"
            onChange={(e) => setRewriteInstructions(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                void applyRewrite();
              }
              if (e.key === "Escape") {
                e.preventDefault();
                cancelOverlay();
              }
            }}
          />
          {rewriteError ? (
            <p className="blog-bubble-rewrite-error" role="alert">
              {rewriteError}
            </p>
          ) : null}
          <div className="blog-bubble-rewrite-actions">
            <BubbleButton
              label={rewriteBusy ? "Rewriting…" : "Rewrite"}
              title="Rewrite with AI"
              disabled={rewriteBusy || !rewriteInstructions.trim()}
              onClick={() => void applyRewrite()}
            />
            <BubbleButton
              label="Cancel"
              title="Cancel"
              disabled={rewriteBusy}
              onClick={cancelOverlay}
            />
          </div>
        </div>
      ) : null}

      {mode === "format" ? (
        <>
          <BubbleButton
            label="B"
            title="Bold"
            disabled={disabled}
            active={editor.isActive("bold")}
            onClick={() => editor.chain().focus().toggleBold().run()}
          />
          <BubbleButton
            label="I"
            title="Italic"
            disabled={disabled}
            active={editor.isActive("italic")}
            onClick={() => editor.chain().focus().toggleItalic().run()}
          />
          <BubbleButton
            label="H2"
            title="Heading"
            disabled={disabled}
            active={editor.isActive("heading", { level: 2 })}
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
          />
          <BubbleButton
            label="H3"
            title="Subheading"
            disabled={disabled}
            active={editor.isActive("heading", { level: 3 })}
            onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
          />
          <BubbleButton
            label="Bullet list"
            title="Bullet list"
            icon={<List className="blog-bubble-tool-icon" strokeWidth={2.25} aria-hidden />}
            disabled={disabled}
            active={editor.isActive("bulletList")}
            onClick={() => editor.chain().focus().toggleBulletList().run()}
          />
          <BubbleButton
            label="Numbered list"
            title="Numbered list"
            icon={<ListOrdered className="blog-bubble-tool-icon" strokeWidth={2.25} aria-hidden />}
            disabled={disabled}
            active={editor.isActive("orderedList")}
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
          />
          <BubbleButton
            label="Link"
            disabled={disabled}
            active={editor.isActive("link")}
            onClick={() => {
              if (editor.isActive("link")) {
                editor.chain().focus().unsetLink().run();
                return;
              }
              const existing = editor.getAttributes("link").href;
              setHref(typeof existing === "string" && existing ? existing : "https://");
              setMode("link");
            }}
          />
          {onRewriteSelection ? (
            <BubbleButton
              label="Rewrite"
              title="Rewrite with AI"
              disabled={disabled}
              onClick={() => {
                const { from, to, empty } = editor.state.selection;
                if (empty) return;
                setSavedSelection({ from, to });
                setSavedText(editor.state.doc.textBetween(from, to, " "));
                setRewriteInstructions("");
                setRewriteError(null);
                setMode("rewrite");
              }}
            />
          ) : null}
        </>
      ) : null}
    </BubbleMenu>
  );
}

export function BlogTipTapEditor({
  value,
  onChange,
  onUploadImage,
  onGenerateAiImage,
  onRewriteSelection,
  onRemoveInlineImage,
  className,
  disabled,
}: BlogTipTapEditorProps) {
  const media = useMemo(
    () => ({
      uploadImage: async (file: File) => {
        if (!onUploadImage) return null;
        return onUploadImage(file);
      },
      generateAiImage: async (prompt: string) => {
        if (!onGenerateAiImage) return null;
        return onGenerateAiImage(prompt);
      },
      requestRemoveInlineImage: onRemoveInlineImage,
      disabled,
    }),
    [disabled, onGenerateAiImage, onRemoveInlineImage, onUploadImage],
  );

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
      }),
      Link.configure({ openOnClick: false, autolink: true }),
      BlogImage.configure({ allowBase64: false }),
      ImagePlaceholder,
      Column,
      Columns,
      Placeholder.configure({
        placeholder: "Type / for commands, or select text to format…",
      }),
      createBlogSlashCommands(),
    ],
    content: value,
    editable: !disabled,
    onUpdate: ({ editor: ed }) => {
      onChange(clonePlainJson(ed.getJSON() as BlogTipTapDoc));
    },
  });

  useEffect(() => {
    if (!editor) return;
    const current = JSON.stringify(editor.getJSON());
    const next = JSON.stringify(value);
    if (current !== next) {
      editor.commands.setContent(value);
    }
  }, [editor, value]);

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(!disabled);
  }, [editor, disabled]);

  useEffect(() => {
    if (!editor) return;
    const storage = editor.storage as {
      image?: { requestRemoveInlineImage?: ((src: string) => Promise<boolean>) | null };
    };
    if (storage.image) {
      storage.image.requestRemoveInlineImage = onRemoveInlineImage ?? null;
    }
  }, [editor, onRemoveInlineImage]);

  if (!editor) return null;

  return (
    <BlogEditorMediaProvider value={media}>
      <div className={cn("blog-tiptap", className)}>
        <SelectionBubble
          editor={editor}
          disabled={disabled}
          onRewriteSelection={onRewriteSelection}
        />
        <EditorContent editor={editor} />
      </div>
    </BlogEditorMediaProvider>
  );
}
