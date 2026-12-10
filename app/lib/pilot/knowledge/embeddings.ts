const EMBEDDING_MODEL = "text-embedding-3-small";
const EMBEDDING_DIMENSIONS = 1536;

export function embeddingDimensions(): number {
  return EMBEDDING_DIMENSIONS;
}

export function embeddingsAvailable(): boolean {
  return Boolean(process.env.OPENAI_API_KEY?.trim());
}

export async function embedTexts(texts: string[]): Promise<number[][] | null> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey || texts.length === 0) {
    return null;
  }

  const inputs = texts.map((text) => text.trim()).filter(Boolean);
  if (inputs.length === 0) {
    return null;
  }

  try {
    const response = await fetch("https://api.openai.com/v1/embeddings", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: EMBEDDING_MODEL,
        input: inputs,
        dimensions: EMBEDDING_DIMENSIONS,
      }),
    });

    if (!response.ok) {
      const body = await response.text();
      console.error("[knowledge] embedding failed", response.status, body.slice(0, 200));
      return null;
    }

    const payload = (await response.json()) as {
      data?: Array<{ embedding?: number[]; index?: number }>;
    };

    const rows = payload.data ?? [];
    if (rows.length !== inputs.length) {
      return null;
    }

    return rows
      .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
      .map((row) => row.embedding ?? []);
  } catch (error) {
    console.error("[knowledge] embedding fetch failed", error);
    return null;
  }
}

export async function embedQuery(text: string): Promise<number[] | null> {
  const vectors = await embedTexts([text]);
  return vectors?.[0] ?? null;
}
