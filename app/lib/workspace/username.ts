/** Slug for one name segment (firstname / lastname). */
export function slugifyNamePart(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "");
}

/** Workspace suffix in usernames (no dots). */
export function slugifyWorkspaceName(workspaceName: string): string {
  return workspaceName
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, "")
    .replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, "");
}

/**
 * Builds `firstname.lastname@workspacename` (e.g. `christiano.ronaldo@acmecorp`).
 * Returns null when first/last/workspace cannot produce a valid handle.
 */
export function buildUsername(
  firstName: string,
  lastName: string,
  workspaceName: string,
): string | null {
  const first = slugifyNamePart(firstName);
  const last = slugifyNamePart(lastName);
  const workspace = slugifyWorkspaceName(workspaceName);

  if (!first || !last || !workspace) {
    return null;
  }

  return `${first}.${last}@${workspace}`;
}

/** Appends `.2`, `.3`, … before `@` when the base username is taken. */
export function withUsernameSuffix(baseUsername: string, suffix: number): string {
  const at = baseUsername.lastIndexOf("@");
  if (at <= 0) {
    return `${baseUsername}.${suffix}`;
  }
  const local = baseUsername.slice(0, at);
  const domain = baseUsername.slice(at);
  return `${local}.${suffix}${domain}`;
}

export function isValidUsername(username: string): boolean {
  return /^[a-z0-9]+(\.[a-z0-9]+)*@[a-z0-9]+$/.test(username);
}
