import { NextResponse } from "next/server";
import { requireUser, jsonError } from "@/lib/api";
import { supabaseAdmin } from "@/lib/supabase/admin";

export async function POST(req: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const body = await req.json().catch(() => ({}));
  if (body?.confirm !== "RESET") return jsonError(400, "Brak potwierdzenia");
  const { error } = await supabaseAdmin().rpc("reset_account" as never, { p_user: auth.user.id, p_start: auth.settings.startBalance } as never);
  if (error) return jsonError(400, error.message);
  return NextResponse.json({ ok: true });
}
