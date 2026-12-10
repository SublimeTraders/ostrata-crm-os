/**
 * Cascade contract for live view styles:
 * 1. Model-authored generic `<style>` blocks stay in place — OSTRATA base styles are
 *    injected after them, so the brand sheet wins conflicts on first generation.
 * 2. Only `<style id="live-view-user-styles">` (explicit user-requested design
 *    deviations, authored on Modify) is re-injected AFTER the base sheet so it wins.
 */

const USER_STYLE_ID = "live-view-user-styles";

export function extractLiveViewUserStyles(html: string): {
  html: string;
  userStyles: string;
} {
  const collected: string[] = [];

  const withoutUserStyles = html.replace(
    /<style\b([^>]*)>([\s\S]*?)<\/style>/gi,
    (match, attrs: string, content: string) => {
      const idMatch = /id=["']([^"']+)["']/i.exec(attrs);
      if (idMatch?.[1] === USER_STYLE_ID) {
        collected.push(content.trim());
        return "";
      }
      return match;
    },
  );

  const merged =
    collected.length > 0
      ? `<style id="${USER_STYLE_ID}">\n${collected.filter(Boolean).join("\n\n")}\n</style>`
      : "";

  return { html: withoutUserStyles, userStyles: merged };
}
