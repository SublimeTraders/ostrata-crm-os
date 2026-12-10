export function parseSlashInput(raw: string): { command: string; args: string } | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/")) return null;
  const body = trimmed.slice(1);
  const space = body.indexOf(" ");
  if (space === -1) return { command: body.toLowerCase(), args: "" };
  return {
    command: body.slice(0, space).toLowerCase(),
    args: body.slice(space + 1).trim(),
  };
}

export function isSlashCommand(text: string): boolean {
  return text.trim().startsWith("/");
}
