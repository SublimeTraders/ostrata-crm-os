"use client";

import { createContext, useContext, type ReactNode } from "react";

export type BlogEditorMediaHandlers = {
  uploadImage: (file: File) => Promise<{ url: string; alt?: string } | null>;
  generateAiImage: (
    prompt: string,
  ) => Promise<{ url: string; alt?: string } | null>;
  /**
   * Ask the host to confirm + delete storage for an inline image.
   * Resolves true when the node should be removed from the document.
   */
  requestRemoveInlineImage?: (src: string) => Promise<boolean>;
  disabled?: boolean;
};

const BlogEditorMediaContext = createContext<BlogEditorMediaHandlers | null>(null);

export function BlogEditorMediaProvider({
  value,
  children,
}: {
  value: BlogEditorMediaHandlers;
  children: ReactNode;
}) {
  return (
    <BlogEditorMediaContext.Provider value={value}>
      {children}
    </BlogEditorMediaContext.Provider>
  );
}

export function useBlogEditorMedia(): BlogEditorMediaHandlers | null {
  return useContext(BlogEditorMediaContext);
}
