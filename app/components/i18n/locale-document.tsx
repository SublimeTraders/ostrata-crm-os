"use client";

import { useServerInsertedHTML } from "next/navigation";
import { useEffect } from "react";

export function LocaleDocument({
  locale,
  children,
}: {
  locale: string;
  children: React.ReactNode;
}) {
  useServerInsertedHTML(() => (
    <script
      dangerouslySetInnerHTML={{
        __html: `document.documentElement.lang=${JSON.stringify(locale)};`,
      }}
    />
  ));

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  return children;
}
