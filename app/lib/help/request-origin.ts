import { headers } from "next/headers";

/** Current request origin (e.g. http://localhost:3000) for external channels like Telegram. */
export async function getRequestOrigin(): Promise<string | undefined> {
  const headerStore = await headers();
  const host = headerStore.get("x-forwarded-host") ?? headerStore.get("host");
  if (!host) {
    return undefined;
  }
  const protocol = headerStore.get("x-forwarded-proto") ?? "http";
  return `${protocol}://${host}`;
}
