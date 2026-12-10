/** Normalize invalid data bindings in stored live view HTML. */

export function normalizeLiveViewDataBindings(html: string): string {
  let next = html.replace(
    /\bdata-key=(["'])([^"']+)(["'])/gi,
    (_match, open: string, key: string, close: string) => {
      const normalized = key.split("?")[0]?.split("#")[0]?.trim() ?? key;
      return `data-key=${open}${normalized}${close}`;
    },
  );

  next = next.replace(
    /\bdata-live-chart-update=(["'])([^"']+)(["'])/gi,
    (_match, open: string, selector: string, close: string) => {
      const trimmed = selector.trim();
      return `data-live-chart-update=${open}${trimmed}${close}`;
    },
  );

  return next;
}

/** Strip invalid query strings from data-key and convert date-filter growth charts to live runtime. */
export function repairLiveViewGrowthCharts(html: string): string {
  let next = html;

  next = next.replace(
    /<([a-zA-Z][\w]*)([^>]*)\bdata-key=(["'])[^"']*by_created_date[^"']*(["'])([^>]*)>/gi,
    (match, tag: string, before: string, q1: string, q2: string, after: string) => {
      if (/data-live-chart=/i.test(match)) return match;
      const schemaMatch = /data-schema-id=(["'])([^"']+)\1/i.exec(match);
      const schemaAttr = schemaMatch ? ` data-schema-id="${schemaMatch[2]}"` : "";
      const chartMatch = /data-chart=(["'])([^"']+)\1/i.exec(match);
      const chartAttr = chartMatch ? ` data-chart="${chartMatch[2]}"` : ` data-chart="line"`;
      const cleanedBefore = before.replace(/\s*data-key=(["'])[^"']*\1/i, "");
      const cleanedAfter = after.replace(/\s*data-key=(["'])[^"']*\1/i, "");
      return `<${tag}${cleanedBefore} data-live-chart="created_date"${schemaAttr}${chartAttr}${cleanedAfter}>`;
    },
  );

  if (!next.includes("data-live-chart-update=")) {
    const chartIdMatch =
      /<(div|section)[^>]*\bid=(["'])([^"']+)\2[^>]*\bdata-live-chart=(["'])created_date\4/i.exec(
        next,
      ) ||
      /<(div|section)[^>]*\bdata-live-chart=(["'])created_date\2[^>]*\bid=(["'])([^"']+)\3/i.exec(
        next,
      );
    const chartSelector = chartIdMatch
      ? `#${chartIdMatch[3] ?? chartIdMatch[4]}`
      : "[data-live-chart]";

    next = next.replace(
      /<button([^>]*)\btype=(["'])button\2([^>]*)>([^<]*(?:update|apply|refresh)[^<]*)<\/button>/gi,
      (match, before: string, q: string, after: string, label: string) => {
        if (/data-live-chart-update=/i.test(match)) return match;
        if (!/chart|graph|view/i.test(label)) return match;
        return `<button${before}type=${q}button${after} data-live-chart-update="${chartSelector}">${label}</button>`;
      },
    );
  }

  const dateInputs = [...next.matchAll(/<input[^>]*\btype=(["'])date\1[^>]*>/gi)];
  if (dateInputs.length >= 2 && next.includes('data-live-chart="created_date"')) {
    const fromId = /id=(["'])([^"']+)\1/i.exec(dateInputs[0][0])?.[2];
    const toId = /id=(["'])([^"']+)\1/i.exec(dateInputs[1][0])?.[2];
    if (fromId && toId) {
      next = next.replace(
        /(<[^>]*\bdata-live-chart=(["'])created_date\2(?![^>]*\bdata-from-input=)[^>]*>)/gi,
        (openTag) => {
          if (/data-from-input=/i.test(openTag)) return openTag;
          return openTag.replace(
            />$/,
            ` data-from-input="#${fromId}" data-to-input="#${toId}">`,
          );
        },
      );
    }
  }

  return next;
}

/** Remove inline drag/drop handlers — runtime guard owns kanban interactions. */
export function stripKanbanInlineHandlers(html: string): string {
  return html
    .replace(/\s+ondrop\s*=\s*("([^"]*)"|'([^']*)')/gi, "")
    .replace(/\s+ondragover\s*=\s*("([^"]*)"|'([^']*)')/gi, "")
    .replace(/\s+ondragstart\s*=\s*("([^"]*)"|'([^']*)')/gi, "")
    .replace(/\s+ondragend\s*=\s*("([^"]*)"|'([^']*)')/gi, "");
}

export function finalizeLiveViewDataBindings(html: string): string {
  return repairLiveViewGrowthCharts(normalizeLiveViewDataBindings(stripKanbanInlineHandlers(html)));
}

const SCHEMA_ID_ATTR_PATTERN =
  /(\bdata-schema-id=)(["'])([0-9a-f-]{36})\2/gi;

/** Replace hallucinated schema UUIDs when the view only binds one schema. */
export function repairLiveViewSchemaIds(html: string, validSchemaIds: string[]): string {
  if (validSchemaIds.length !== 1) {
    return html;
  }

  const valid = new Set(validSchemaIds.map((id) => id.toLowerCase()));
  const canonicalId = validSchemaIds[0];

  return html.replace(SCHEMA_ID_ATTR_PATTERN, (match, prefix: string, quote: string, id: string) => {
    if (valid.has(id.toLowerCase())) {
      return match;
    }
    return `${prefix}${quote}${canonicalId}${quote}`;
  });
}

export function resolveRepairSchemaIds(input: {
  contextSchemaIds?: string[];
  targetSchemaIds: string[];
}): string[] {
  if (input.contextSchemaIds?.length === 1) {
    return input.contextSchemaIds;
  }
  if (input.targetSchemaIds.length === 1) {
    return input.targetSchemaIds;
  }
  return input.targetSchemaIds;
}

export function finalizeLiveViewHtml(html: string, validSchemaIds: string[]): string {
  return repairLiveViewSchemaIds(finalizeLiveViewDataBindings(html), validSchemaIds);
}
