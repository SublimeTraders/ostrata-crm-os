"use client";

import { useServerInsertedHTML } from "next/navigation";
import { useRef } from "react";

import { THEME_INIT_SCRIPT } from "@/components/theme/theme-init-script";

/** Applies saved theme (or system) before paint without a <script> in the React tree (React 19). */
export function ThemeScript() {
  const inserted = useRef(false);

  useServerInsertedHTML(() => {
    if (inserted.current) return null;
    inserted.current = true;
    return <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />;
  });

  return null;
}
