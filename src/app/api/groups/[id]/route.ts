import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/api";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { groupDetail, isMember } from "@/lib/groups";
import { settlePending } from "@/lib/settle";
import type { Period } from "@/lib/group-types";

export const dynamic = "force-dynamic";

let lastSettle = 0;

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  if (!(await isMember(id, auth.user.id))) return jsonError(404, "Nie należysz do tej grupy");
  const p = new URL(req.url).searchParams.get("period");
  const period: Period = p === "7" || p === "30" ? p : "all";
  // kupony znajomych rozliczają się także wtedy, gdy oni nie mają otwartej aplikacji
  if (Date.now() - lastSettle > 60_000) {
    lastSettle = Date.now();
    await settlePending().catch(() => null);
  }
  try {
    return NextResponse.json(await groupDetail(id, auth.user.id, period));
  } catch (err) {
    return jsonError(500, (err as Error).message);
  }
}

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("leave") }),
  z.object({
    action: z.literal("challenge"),
    title: z.string().trim().min(2, "Nazwa wyzwania: co najmniej 2 znaki").max(60),
    endsAt: z.string().datetime(),
    fee: z.number().min(0).max(1_000_000),
  }),
  z.object({ action: z.literal("joinChallenge"), challengeId: z.string().uuid() }),
  z.object({ action: z.literal("cancelChallenge"), challengeId: z.string().uuid() }),
]);

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  if (!(await isMember(id, auth.user.id))) return jsonError(404, "Nie należysz do tej grupy");
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, parsed.error.issues[0]?.message ?? "Nieprawidłowe dane");
  const b = parsed.data;
  const db = supabaseAdmin();
  const u = auth.user.id;
  let res;
  if (b.action === "leave") res = await db.rpc("leave_group" as never, { p_user: u, p_group: id } as never);
  else if (b.action === "challenge") res = await db.rpc("create_challenge" as never, { p_user: u, p_group: id, p_title: b.title, p_ends: b.endsAt, p_fee: Math.round(b.fee * 100) / 100 } as never);
  else {
    const { data: ch } = await db.from("challenges").select("group_id").eq("id", b.challengeId).maybeSingle();
    if ((ch as { group_id?: string } | null)?.group_id !== id) return jsonError(404, "Nie ma takiego wyzwania");
    res = await db.rpc((b.action === "joinChallenge" ? "join_challenge" : "cancel_challenge") as never, { p_user: u, p_challenge: b.challengeId } as never);
  }
  if (res.error) return jsonError(400, res.error.message);
  return NextResponse.json({ ok: true, id: res.data ?? null });
}
