import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser, jsonError } from "@/lib/api";
import { supabaseAdmin } from "@/lib/supabase/admin";

const Body = z.object({ amount: z.number().refine((v) => v !== 0 && Math.abs(v) <= 100_000_000), note: z.string().max(120).optional() });

export async function POST(req: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Podaj poprawną kwotę");
  const amount = Math.round(parsed.data.amount * 100) / 100;
  const { data, error } = await supabaseAdmin().rpc("wallet_adjust" as never, { p_user: auth.user.id, p_amount: amount, p_note: parsed.data.note ?? "" } as never);
  if (error) return jsonError(400, error.message);
  return NextResponse.json({ balance: Number(data) });
}
