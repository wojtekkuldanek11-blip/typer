import "server-only";
import { NextResponse } from "next/server";
import { supabaseConfigured } from "./supabase/env";
import { supabaseServer } from "./supabase/server";
import { loadSettings } from "./service";

export function jsonError(status: number, error: string, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ error, ...extra }, { status });
}

/** Zalogowany użytkownik + jego ustawienia, albo gotowa odpowiedź z błędem. */
export async function requireUser() {
  if (!supabaseConfigured()) return { response: jsonError(500, "Brak konfiguracji Supabase w .env.local") } as const;
  const sb = await supabaseServer();
  const { data } = await sb.auth.getUser();
  if (!data.user) return { response: jsonError(401, "Zaloguj się") } as const;
  const settings = await loadSettings(sb, data.user.id);
  return { user: data.user, sb, settings } as const;
}
