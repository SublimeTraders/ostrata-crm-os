/**
 * Qwen/DashScope (OpenAI-compatible) rejects response_format json_object unless
 * some message contains the word "json". AI SDK generateObject sets that format.
 */
export function ensureJsonModeInPrompt(text: string): string {
  if (/\bjson\b/i.test(text)) {
    return text;
  }
  return `${text.trim()}\n\nRespond with a valid JSON object only.`;
}
