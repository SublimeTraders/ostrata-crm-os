import { parseSlashInput } from "@/lib/operations/parse-slash";

export function parseGuideCommand(text: string): { query: string } | null {
  const parsed = parseSlashInput(text);
  if (!parsed || parsed.command !== "guide") {
    return null;
  }
  return { query: parsed.args.trim() };
}
