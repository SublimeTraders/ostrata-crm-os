/**
 * Strip / rewrite markdown the Pilot chat UI cannot render
 * (headers, tables, horizontal rules). Keeps **bold**, `code`, and [links](url).
 */
export function sanitizePilotChatText(text: string): string {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      out.push("");
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      continue;
    }

    const header = /^(#{1,6})\s+(.+)$/.exec(trimmed);
    if (header) {
      out.push(`**${header[2]!.trim()}**`);
      continue;
    }

    if (trimmed.includes("|")) {
      const pipeCount = (trimmed.match(/\|/g) ?? []).length;
      const looksLikeTableSep = /^\|?[\s:-]+\|[\s|:-]*$/.test(trimmed);
      const looksLikeTableRow =
        pipeCount >= 2 &&
        (/^\|/.test(trimmed) || /\|\s*$/.test(trimmed) || /\|.+\|/.test(trimmed));
      if (looksLikeTableSep) {
        continue;
      }
      if (looksLikeTableRow) {
        const cells = trimmed
          .split("|")
          .map((cell) => cell.trim())
          .filter(Boolean)
          .filter((cell) => !/^:?-{3,}:?$/.test(cell));
        if (cells.length > 0) {
          out.push(cells.join(" · "));
          continue;
        }
      }
    }

    out.push(line);
  }

  return out
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
