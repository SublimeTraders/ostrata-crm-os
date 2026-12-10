// Repro: exact generateObject call path used by classifyPilotTurnIntent.
import { readFileSync } from "node:fs";
import { createOpenAI } from "@ai-sdk/openai";
import { generateObject } from "ai";
import { z } from "zod";
import { Agent } from "undici";

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split("\n")
    .filter((l) => l.includes("=") && !l.startsWith("#"))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
    }),
);

const baseURL = `https://${env.DASHSCOPE_WORKSPACE_ID}.eu-central-1.maas.aliyuncs.com/compatible-mode/v1`;
const dispatcher = new Agent({ connectTimeout: 60_000, headersTimeout: 300_000, bodyTimeout: 300_000 });

const compatFetch = async (input, init) => {
  if (init?.body && typeof init.body === "string") {
    try {
      const body = JSON.parse(init.body);
      if (Array.isArray(body.messages)) {
        body.messages = body.messages.map((m) => (m.role === "developer" ? { ...m, role: "system" } : m));
      }
      console.log("REQUEST keys:", Object.keys(body).join(","), "response_format:", JSON.stringify(body.response_format));
      init = { ...init, body: JSON.stringify(body) };
    } catch {}
  }
  const res = await fetch(input, { ...init, dispatcher });
  return res;
};

const qwen = createOpenAI({ apiKey: env.DASHSCOPE_API_KEY, baseURL, name: "qwen", fetch: compatFetch });

const schema = z.object({
  intent: z.enum(["record_create", "record_update", "record_delete", "search", "live_view", "company_create", "reply", "other"]),
  object_names: z.array(z.string()).nullable(),
  confidence: z.number(),
});

import { asSchema } from "@ai-sdk/provider-utils";

const jsonSchemaText = JSON.stringify(asSchema(schema).jsonSchema);

for (const modelId of ["qwen3.6-plus", "qwen3.6-flash"]) {
  const started = Date.now();
  try {
    const result = await generateObject({
      model: qwen.chat(modelId),
      schema,
      system:
        "Classify the CRM user turn. Reply in json.\n\nYour reply MUST be a single JSON object that validates against this JSON schema (no extra keys):\n" +
        jsonSchemaText,
      prompt: "User message: create a deal amount 1k for bnp paribas. Reply in json.",
    });
    console.log(modelId, "OK in", Date.now() - started, "ms:", JSON.stringify(result.object));
  } catch (err) {
    console.log(modelId, "FAILED in", Date.now() - started, "ms");
    console.log("  name:", err?.name);
    console.log("  message:", err?.message?.slice(0, 500));
    if (err?.cause) console.log("  cause:", String(err.cause).slice(0, 300));
    if (err?.responseBody) console.log("  responseBody:", String(err.responseBody).slice(0, 500));
    if (err?.text) console.log("  text:", String(err.text).slice(0, 300));
  }
}
