export const DEFAULT_MCP_CONNECTION_NAME = "OSTRATA";

export function normalizeMcpConnectionName(name: string): string {
  return name.trim().slice(0, 120);
}

export function isMcpConnectionNameTaken(
  name: string,
  existing: readonly { name: string; revokedAt: string | null }[],
): boolean {
  const normalized = normalizeMcpConnectionName(name).toLowerCase();
  if (!normalized) {
    return false;
  }
  return existing.some(
    (row) => !row.revokedAt && row.name.trim().toLowerCase() === normalized,
  );
}

export function suggestMcpConnectionName(
  existing: readonly { name: string; revokedAt: string | null }[],
  base = DEFAULT_MCP_CONNECTION_NAME,
): string {
  if (!isMcpConnectionNameTaken(base, existing)) {
    return base;
  }
  let index = 2;
  while (isMcpConnectionNameTaken(`${base}-${index}`, existing)) {
    index += 1;
  }
  return `${base}-${index}`;
}
