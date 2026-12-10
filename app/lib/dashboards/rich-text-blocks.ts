export type RichTextBlockType =
  | "paragraph"
  | "heading1"
  | "heading2"
  | "heading3"
  | "info"
  | "bullet";

export type RichTextBlock = {
  id: string;
  type: RichTextBlockType;
  text: string;
};

export type RichTextSlashCommand = {
  type: RichTextBlockType;
  labelKey:
    | "richCmdParagraph"
    | "richCmdHeading1"
    | "richCmdHeading2"
    | "richCmdHeading3"
    | "richCmdInfo"
    | "richCmdBullet";
  descriptionKey:
    | "richCmdParagraphDesc"
    | "richCmdHeading1Desc"
    | "richCmdHeading2Desc"
    | "richCmdHeading3Desc"
    | "richCmdInfoDesc"
    | "richCmdBulletDesc";
  aliases: string[];
};

export const RICH_TEXT_SLASH_COMMANDS: RichTextSlashCommand[] = [
  {
    type: "paragraph",
    labelKey: "richCmdParagraph",
    descriptionKey: "richCmdParagraphDesc",
    aliases: ["paragraph", "text", "p"],
  },
  {
    type: "heading1",
    labelKey: "richCmdHeading1",
    descriptionKey: "richCmdHeading1Desc",
    aliases: ["h1", "heading1", "title"],
  },
  {
    type: "heading2",
    labelKey: "richCmdHeading2",
    descriptionKey: "richCmdHeading2Desc",
    aliases: ["h2", "heading2", "subtitle"],
  },
  {
    type: "heading3",
    labelKey: "richCmdHeading3",
    descriptionKey: "richCmdHeading3Desc",
    aliases: ["h3", "heading3"],
  },
  {
    type: "info",
    labelKey: "richCmdInfo",
    descriptionKey: "richCmdInfoDesc",
    aliases: ["info", "callout", "note"],
  },
  {
    type: "bullet",
    labelKey: "richCmdBullet",
    descriptionKey: "richCmdBulletDesc",
    aliases: ["bullet", "list", "ul"],
  },
];

const DOC_VERSION = 1;

type StoredDoc = {
  version: number;
  blocks: RichTextBlock[];
};

function newBlockId(): string {
  return crypto.randomUUID();
}

export function createRichTextBlock(
  type: RichTextBlockType = "paragraph",
  text = "",
): RichTextBlock {
  return { id: newBlockId(), type, text };
}

export function emptyRichTextBlocks(): RichTextBlock[] {
  return [createRichTextBlock("paragraph")];
}

export function serializeRichTextBlocks(blocks: RichTextBlock[]): string {
  const doc: StoredDoc = { version: DOC_VERSION, blocks };
  return JSON.stringify(doc);
}

export function parseRichTextBlocks(raw: string): RichTextBlock[] {
  const trimmed = raw.trim();
  if (!trimmed) {
    return emptyRichTextBlocks();
  }

  try {
    const parsed = JSON.parse(trimmed) as Partial<StoredDoc>;
    if (
      parsed &&
      typeof parsed === "object" &&
      Array.isArray(parsed.blocks) &&
      parsed.blocks.length > 0
    ) {
      return parsed.blocks.map((block) => ({
        id: typeof block.id === "string" ? block.id : newBlockId(),
        type: isRichTextBlockType(block.type) ? block.type : "paragraph",
        text: typeof block.text === "string" ? block.text : "",
      }));
    }
  } catch {
    // Legacy plain-text body → one paragraph per line.
  }

  return trimmed.split(/\n+/).map((line) => createRichTextBlock("paragraph", line));
}

function isRichTextBlockType(value: unknown): value is RichTextBlockType {
  return (
    value === "paragraph" ||
    value === "heading1" ||
    value === "heading2" ||
    value === "heading3" ||
    value === "info" ||
    value === "bullet"
  );
}

export function filterRichTextSlashCommands(
  query: string,
): RichTextSlashCommand[] {
  const q = query.trim().toLowerCase();
  if (!q) return RICH_TEXT_SLASH_COMMANDS;
  return RICH_TEXT_SLASH_COMMANDS.filter((command) => {
    if (command.aliases.some((alias) => alias.startsWith(q) || alias.includes(q))) {
      return true;
    }
    return command.type.includes(q);
  });
}
