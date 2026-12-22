import { NextResponse } from "next/server";
import { jsonError, requireUser } from "@/lib/api";
import { cashOut } from "@/lib/cashout-server";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return jsonError(400, "Zły identyfikator");
  const seen = Number((await req.json().catch(() => null))?.amount);
  if (!(seen > 0)) return jsonError(400, "Brak kwoty");
  try {
    const r = await cashOut(auth.user.id, id, seen, auth.settings);
    if (!r.ok) return jsonError(r.status, r.error, { amount: r.amount });
    return NextResponse.json({ amount: r.amount });
  } catch (err) {
    return jsonError(502, `Nie udało się wycenić kuponu: ${(err as Error).message}`);
  }
}
