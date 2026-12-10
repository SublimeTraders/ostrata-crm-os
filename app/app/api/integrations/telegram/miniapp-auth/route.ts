import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import {
  clearImpersonatedSessionCache,
  mintImpersonatedSession,
} from "@/lib/integrations/telegram/impersonation";
import { validateTelegramInitData } from "@/lib/integrations/telegram/validate-init-data";
import { getUserTelegramLinkByTelegramUserId } from "@/lib/integrations/telegram/user-telegram-link";
import { getSupabaseAnonKey, getSupabaseUrl } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  let body: { initData?: string };
  try {
    body = (await request.json()) as { initData?: string };
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON." }, { status: 400 });
  }

  if (!body.initData) {
    return NextResponse.json({ ok: false, error: "Missing initData." }, { status: 400 });
  }

  const validated = validateTelegramInitData(body.initData);
  if (!validated.ok) {
    return NextResponse.json({ ok: false, error: validated.error }, { status: 401 });
  }

  const link = await getUserTelegramLinkByTelegramUserId(validated.user.id);
  if (!link) {
    return NextResponse.json(
      { ok: false, error: "Telegram account not linked to OSTRATA." },
      { status: 403 },
    );
  }

  try {
    const cookieStore = await cookies();
    const supabase = createServerClient(getSupabaseUrl(), getSupabaseAnonKey(), {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        },
      },
    });

    const trySetSession = async () => {
      const session = await mintImpersonatedSession(link.userId);
      return supabase.auth.setSession({
        access_token: session.accessToken,
        refresh_token: session.refreshToken,
      });
    };

    let { error } = await trySetSession();
    if (error) {
      // Cached session may have been revoked (e.g. user signed out everywhere) — mint fresh.
      clearImpersonatedSessionCache(link.userId);
      ({ error } = await trySetSession());
    }

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Auth failed.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
