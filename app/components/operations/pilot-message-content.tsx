import Link from "next/link";
import { Fragment } from "react";

import { sanitizePilotChatText } from "@/lib/ai/sanitize-pilot-chat-text";
import { parsePilotRecordOperationsDeepLink } from "@/lib/operations/pilot-record-url";

type InlinePart =
  | { type: "text"; value: string }
  | { type: "bold"; value: string }
  | { type: "code"; value: string }
  | { type: "link"; label: string; href: string };

type Props = {
  content: string;
  onOpenLinkedRecord?: (targetSchemaId: string, recordId: string) => void;
};

/** Minimal inline formatting: **bold**, `code`, and [links](/path). */
export function PilotMessageContent({ content, onOpenLinkedRecord }: Props) {
  const safeContent = sanitizePilotChatText(content);
  const lines = safeContent.split("\n");

  return (
    <div className="pilot-message-body whitespace-pre-wrap text-[length:var(--text-md)] leading-[var(--lh-relaxed)] text-[var(--fg-2)]">
      {lines.map((line, lineIndex) => (
        <Fragment key={lineIndex}>
          {lineIndex > 0 ? <br /> : null}
          <LineParts line={line} onOpenLinkedRecord={onOpenLinkedRecord} />
        </Fragment>
      ))}
    </div>
  );
}

function parseLineParts(line: string): InlinePart[] {
  const parts: InlinePart[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let last = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(line)) !== null) {
    if (match.index > last) {
      parts.push({ type: "text", value: line.slice(last, match.index) });
    }
    const token = match[0];
    if (token.startsWith("**")) {
      parts.push({ type: "bold", value: token.slice(2, -2) });
    } else if (token.startsWith("`")) {
      parts.push({ type: "code", value: token.slice(1, -1) });
    } else if (token.startsWith("[")) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch) {
        parts.push({ type: "link", label: linkMatch[1]!, href: linkMatch[2]! });
      } else {
        parts.push({ type: "text", value: token });
      }
    } else {
      parts.push({ type: "text", value: token });
    }
    last = match.index + token.length;
  }

  if (last < line.length) {
    parts.push({ type: "text", value: line.slice(last) });
  }

  return parts;
}

function renderLinkLabel(label: string) {
  const segments = label.split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
  if (segments.length === 1 && !segments[0]!.includes("**")) {
    return label;
  }
  return segments.map((segment, index) => {
    if (segment.startsWith("**") && segment.endsWith("**")) {
      return (
        <strong key={index} className="font-medium text-[var(--fg-1)]">
          {segment.slice(2, -2)}
        </strong>
      );
    }
    return <Fragment key={index}>{segment}</Fragment>;
  });
}

function LineParts({
  line,
  onOpenLinkedRecord,
}: {
  line: string;
  onOpenLinkedRecord?: (targetSchemaId: string, recordId: string) => void;
}) {
  const parts = parseLineParts(line);
  const linkClassName =
    "font-medium text-[var(--accent)] underline-offset-2 hover:underline";

  if (parts.length === 0) {
    return <>{line || "\u00a0"}</>;
  }

  return (
    <>
      {parts.map((part, i) => {
        if (part.type === "bold") {
          return (
            <strong key={i} className="font-medium text-[var(--fg-1)]">
              {part.value}
            </strong>
          );
        }
        if (part.type === "code") {
          return (
            <code key={i} className="t-code">
              {part.value}
            </code>
          );
        }
        if (part.type === "link") {
          const deepLink = onOpenLinkedRecord
            ? parsePilotRecordOperationsDeepLink(part.href)
            : null;
          if (deepLink) {
            return (
              <button
                key={i}
                type="button"
                className={`${linkClassName} inline cursor-pointer border-0 bg-transparent p-0 text-left`}
                onClick={() =>
                  onOpenLinkedRecord!(deepLink.schemaId, deepLink.recordId)
                }
              >
                {renderLinkLabel(part.label)}
              </button>
            );
          }
          if (part.href.startsWith("/")) {
            return (
              <Link key={i} href={part.href} className={linkClassName}>
                {renderLinkLabel(part.label)}
              </Link>
            );
          }
          return (
            <a
              key={i}
              href={part.href}
              className={linkClassName}
              target="_blank"
              rel="noopener noreferrer"
            >
              {renderLinkLabel(part.label)}
            </a>
          );
        }
        return <Fragment key={i}>{part.value}</Fragment>;
      })}
    </>
  );
}
