"use client";

import type { Editor } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";

import {
  BlogImagePlaceholderView,
  BlogImageView,
} from "@/components/admin/blog/blog-image-nodes";
import {
  BlogImage as BlogImageBase,
  ImagePlaceholder as ImagePlaceholderBase,
} from "@/lib/blog/tiptap-extensions";

export type BlogImageEditorStorage = {
  requestRemoveInlineImage: ((src: string) => Promise<boolean>) | null;
};

function imageStorage(editor: Editor): BlogImageEditorStorage | undefined {
  return (editor.storage as { image?: BlogImageEditorStorage }).image;
}

function confirmAndDeleteSelectedImage(editor: Editor): boolean {
  if (!editor.isActive("image")) return false;
  const src = editor.getAttributes("image").src;
  if (typeof src !== "string" || !src) return false;

  const request = imageStorage(editor)?.requestRemoveInlineImage;
  if (!request) return false;

  void request(src).then((ok) => {
    if (!ok) return;
    if (editor.isDestroyed) return;
    editor.chain().focus().deleteSelection().run();
  });
  return true;
}

export const BlogImage = BlogImageBase.extend({
  addStorage() {
    return {
      requestRemoveInlineImage: null,
    } satisfies BlogImageEditorStorage;
  },

  addNodeView() {
    return ReactNodeViewRenderer(BlogImageView);
  },

  addKeyboardShortcuts() {
    return {
      Backspace: ({ editor }) => confirmAndDeleteSelectedImage(editor),
      Delete: ({ editor }) => confirmAndDeleteSelectedImage(editor),
    };
  },
});

export const ImagePlaceholder = ImagePlaceholderBase.extend({
  addNodeView() {
    return ReactNodeViewRenderer(BlogImagePlaceholderView);
  },
});
