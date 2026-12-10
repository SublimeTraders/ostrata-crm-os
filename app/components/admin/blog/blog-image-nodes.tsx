"use client";

import type { NodeViewProps } from "@tiptap/react";
import { NodeViewWrapper } from "@tiptap/react";
import { useRef, useState } from "react";

import { useBlogEditorMedia } from "@/components/admin/blog/blog-editor-media-context";
import { cn } from "@/lib/utils";

type Mode = "choose" | "ai" | "loading";
type LoadingKind = "upload" | "generate";

function replaceWithImage(
  props: NodeViewProps,
  attrs: { src: string; alt?: string; align?: string },
) {
  const pos = props.getPos();
  if (typeof pos !== "number") return;
  props.editor
    .chain()
    .focus()
    .insertContentAt(
      { from: pos, to: pos + props.node.nodeSize },
      {
        type: "image",
        attrs: {
          src: attrs.src,
          alt: attrs.alt ?? "",
          align: attrs.align ?? "center",
          layout: "full",
        },
      },
    )
    .run();
}

export function BlogImagePlaceholderView(props: NodeViewProps) {
  const media = useBlogEditorMedia();
  const fileRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<Mode>("choose");
  const [loadingKind, setLoadingKind] = useState<LoadingKind>("generate");
  const [prompt, setPrompt] = useState("");
  const [error, setError] = useState<string | null>(null);
  const disabled = Boolean(media?.disabled || props.editor.isEditable === false);

  async function handleUpload(file: File) {
    if (!media?.uploadImage) {
      setError("Upload is not available.");
      return;
    }
    setError(null);
    setLoadingKind("upload");
    setMode("loading");
    const uploaded = await media.uploadImage(file);
    if (!uploaded) {
      setError("Upload failed.");
      setMode("choose");
      return;
    }
    replaceWithImage(props, { src: uploaded.url, alt: uploaded.alt ?? "" });
  }

  async function handleGenerate() {
    const text = prompt.trim();
    if (!text) {
      setError("Describe the image you want.");
      return;
    }
    if (!media?.generateAiImage) {
      setError("AI image generation is not available.");
      return;
    }
    setError(null);
    setLoadingKind("generate");
    setMode("loading");
    const generated = await media.generateAiImage(text);
    if (!generated) {
      setError("Generation failed. Try again.");
      setMode("ai");
      return;
    }
    replaceWithImage(props, {
      src: generated.url,
      alt: generated.alt ?? text.slice(0, 120),
    });
  }

  return (
    <NodeViewWrapper
      className={cn(
        "blog-image-placeholder",
        props.selected && "is-selected",
      )}
      data-drag-handle
    >
      <div className="blog-image-placeholder-frame" contentEditable={false}>
        {mode === "loading" ? (
          <div className="blog-image-placeholder-loading" aria-live="polite">
            <span className="blog-image-placeholder-spinner" aria-hidden />
            <span>{loadingKind === "upload" ? "Uploading…" : "Generating image…"}</span>
          </div>
        ) : null}

        {mode === "choose" ? (
          <div className="blog-image-placeholder-actions">
            <button
              type="button"
              className="blog-image-placeholder-btn"
              disabled={disabled || !media?.uploadImage}
              onClick={() => fileRef.current?.click()}
            >
              Upload image
            </button>
            <button
              type="button"
              className="blog-image-placeholder-btn blog-image-placeholder-btn--primary"
              disabled={disabled || !media?.generateAiImage}
              onClick={() => {
                setError(null);
                setMode("ai");
              }}
            >
              Generate with AI
            </button>
          </div>
        ) : null}

        {mode === "ai" ? (
          <div className="blog-image-placeholder-ai">
            <button
              type="button"
              className="blog-image-placeholder-back"
              disabled={disabled}
              onClick={() => {
                setError(null);
                setMode("choose");
              }}
            >
              ← Back
            </button>
            <textarea
              className="blog-image-placeholder-prompt"
              value={prompt}
              disabled={disabled}
              rows={3}
              placeholder="Describe the image…"
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  void handleGenerate();
                }
              }}
            />
            <button
              type="button"
              className="blog-image-placeholder-btn blog-image-placeholder-btn--primary"
              disabled={disabled || !prompt.trim()}
              onClick={() => void handleGenerate()}
            >
              Generate
            </button>
          </div>
        ) : null}

        {error ? (
          <p className="blog-image-placeholder-error" role="alert">
            {error}
          </p>
        ) : null}
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="sr-only"
        disabled={disabled}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void handleUpload(file);
        }}
      />
    </NodeViewWrapper>
  );
}

export function BlogImageView(props: NodeViewProps) {
  const media = useBlogEditorMedia();
  const align = (props.node.attrs.align as string) || "center";
  const src = props.node.attrs.src as string;
  const alt = (props.node.attrs.alt as string) || "";
  const layout = (props.node.attrs.layout as string) || "full";
  const [removing, setRemoving] = useState(false);
  const disabled = Boolean(media?.disabled || props.editor.isEditable === false || removing);

  async function handleRemove() {
    if (disabled) return;
    setRemoving(true);
    try {
      if (media?.requestRemoveInlineImage) {
        const confirmed = await media.requestRemoveInlineImage(src);
        if (!confirmed) return;
      }
      props.deleteNode();
    } finally {
      setRemoving(false);
    }
  }

  return (
    <NodeViewWrapper
      className={cn(
        "blog-inline-image-view",
        `blog-inline-image-view--${align}`,
        props.selected && "is-selected",
      )}
      data-drag-handle
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        className={cn(
          "blog-inline-image-view-img",
          `blog-inline-image--${layout}`,
        )}
        draggable={false}
      />
      {props.selected ? (
        <div className="blog-inline-image-align" contentEditable={false}>
          {(["left", "center", "right"] as const).map((value) => (
            <button
              key={value}
              type="button"
              title={`Align ${value}`}
              disabled={disabled}
              className={cn(
                "blog-inline-image-align-btn",
                align === value && "is-active",
              )}
              onClick={() => props.updateAttributes({ align: value })}
            >
              {value === "left" ? "Left" : value === "right" ? "Right" : "Center"}
            </button>
          ))}
          <button
            type="button"
            title="Remove image"
            disabled={disabled}
            className="blog-inline-image-align-btn"
            onClick={() => void handleRemove()}
          >
            {removing ? "…" : "✕"}
          </button>
        </div>
      ) : null}
    </NodeViewWrapper>
  );
}
