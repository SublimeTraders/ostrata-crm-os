export const THEME_STORAGE_KEY = "ostrata-theme";

export const THEME_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

/** SSR: cookie `light`/`dark` win. `system` and missing fall back to dark. */
export function resolveSsrTheme(value: string | undefined | null): "dark" | "light" {
  return value === "light" || value === "dark" ? value : "dark";
}

/**
 * Blocking inline script — apply stored theme before paint, and mirror preference
 * into a cookie so the next SSR html `data-theme` matches (avoids hydration reset).
 */
export const THEME_INIT_SCRIPT =
  'try{var k="ostrata-theme";var t=localStorage.getItem(k);var r;if(t==="light"||t==="dark"){r=t;}else{r=window.matchMedia("(prefers-color-scheme: light)").matches?"light":"dark";}document.documentElement.setAttribute("data-theme",r);if(t==="light"||t==="dark"||t==="system"){document.cookie=k+"="+t+"; path=/; max-age=31536000; SameSite=Lax"+(location.protocol==="https:"?"; Secure":"");}}catch(e){}';
