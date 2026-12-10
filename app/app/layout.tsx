import type { ReactNode } from "react";
import { cookies, headers } from "next/headers";

import { TelegramWebAppScript } from "@/components/telegram/telegram-web-app-script";
import { ThemeScript } from "@/components/theme/theme-script";
import {
  THEME_STORAGE_KEY,
  resolveSsrTheme,
} from "@/components/theme/theme-init-script";
import { defaultLocale, isAppLocale } from "@/i18n/config";

/** Prefer next-intl locale header so crawlers see lang without waiting on client JS. */
async function resolveHtmlLang(): Promise<string> {
  const h = await headers();
  const fromIntl = h.get("x-next-intl-locale");
  if (fromIntl && isAppLocale(fromIntl)) return fromIntl;
  return defaultLocale;
}

export default async function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  const [lang, cookieStore] = await Promise.all([resolveHtmlLang(), cookies()]);
  const ssrTheme = resolveSsrTheme(cookieStore.get(THEME_STORAGE_KEY)?.value);

  return (
    <html
      lang={lang}
      data-theme={ssrTheme}
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      <body className="flex min-h-screen flex-col bg-background">
        {/* Inject before paint via useServerInsertedHTML — not a <script> in the React tree (React 19). */}
        <ThemeScript />
        <TelegramWebAppScript />
        {children}
      </body>
    </html>
  );
}
