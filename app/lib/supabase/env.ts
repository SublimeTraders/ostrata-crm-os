/**
 * Supabase URL and anon key from env. Use the names from Supabase → Settings → API.
 */

export function getSupabaseUrl(): string {
  const url =
    process.env.SUPABASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!url) {
    throw new Error(
      "Set SUPABASE_URL or NEXT_PUBLIC_SUPABASE_URL to your Project URL (Supabase → Project Settings → API).",
    );
  }
  return url;
}

export function getSupabaseAnonKey(): string {
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    process.env.SUPABASE_ANON_KEY?.trim();
  if (!key) {
    throw new Error(
      "Set NEXT_PUBLIC_SUPABASE_ANON_KEY or SUPABASE_ANON_KEY to your anon public key (Supabase → Project Settings → API).",
    );
  }
  return key;
}

/** Server-only service role key for privileged admin operations. */
export function getSupabaseServiceRoleKey(): string {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!key) {
    throw new Error(
      "Set SUPABASE_SERVICE_ROLE_KEY for platform admin server actions (never expose to the client).",
    );
  }
  return key;
}
