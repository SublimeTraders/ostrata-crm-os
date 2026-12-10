/** Minimal Redis surface used by registry rate limiting and quotas. */
export type RegistryRedisLike = {
  incr(key: string): Promise<number>;
  expire(key: string, seconds: number): Promise<number>;
};

/**
 * Resolve Upstash REST credentials from env.
 * Vercel Upstash integration sets KV_REST_API_*; Upstash console / local dev use UPSTASH_REDIS_REST_*.
 */
export function resolveRegistryRedisRestCredentials(): { url: string; token: string } | null {
  const url =
    process.env.KV_REST_API_URL?.trim() ||
    process.env.UPSTASH_REDIS_REST_URL?.trim() ||
    "";
  const token =
    process.env.KV_REST_API_TOKEN?.trim() ||
    process.env.UPSTASH_REDIS_REST_TOKEN?.trim() ||
    "";
  if (!url || !token) {
    return null;
  }
  return { url, token };
}

export async function createRegistryRedisClient(): Promise<RegistryRedisLike | null> {
  const credentials = resolveRegistryRedisRestCredentials();
  if (!credentials) {
    return null;
  }

  try {
    const { Redis } = await import("@upstash/redis");
    return new Redis(credentials) as RegistryRedisLike;
  } catch {
    return null;
  }
}
