import { NextResponse } from "next/server";
import { requireUser, jsonError } from "@/lib/api";
import { supabaseAdmin } from "@/lib/supabase/admin";

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return jsonError(400, "Zły identyfikator");
  const { error } = await supabaseAdmin().rpc("cancel_bet" as never, { p_user: auth.user.id, p_bet: id } as never);
  if (error) return jsonError(400, error.message);
  return NextResponse.json({ ok: true });
}
