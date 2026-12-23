import { after, NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/api";
import { isMember } from "@/lib/groups";
import { isLeague } from "@/lib/leagues";
import * as play from "@/lib/play";
import { EMOJI } from "@/lib/play-types";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const PARTS = { season: play.seasonData, typer: play.typerData, duels: play.duelsData, shared: play.sharedData, pools: play.poolsData, chat: play.chatData, social: play.socialData };

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/.test(id) || !(await isMember(id, auth.user.id))) return jsonError(404, "Nie należysz do tej grupy");
  const part = new URL(req.url).searchParams.get("part") as keyof typeof PARTS;
  if (!PARTS[part]) return jsonError(400, "Nieznana część");
  after(() => play.settlePlay().catch(() => null));
  try {
    return NextResponse.json(await PARTS[part](id, auth.user.id));
  } catch (err) {
    return jsonError(err instanceof play.PlayError ? 400 : 500, (err as Error).message);
  }
}

const id = z.string().uuid();
const ev = z.string().regex(/^\d+$/);
const league = z.string().refine(isLeague, "Nieznana liga");
const pick = z.enum(["1", "X", "2"]);
const goals = z.number().int().min(0).max(20);
const stake = z.number().positive("Wpisz stawkę").max(10_000_000);
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("round"), league: z.string().max(40) }),
  z.object({ action: z.literal("tips"), round: id, tips: z.array(z.object({ event_id: ev, h: goals, a: goals })).min(1, "Wpisz co najmniej jeden wynik").max(10) }),
  z.object({ action: z.literal("duel"), opponent: id, league, eventId: ev, pick, stake }),
  z.object({ action: z.literal("duelAnswer"), duel: id, pick: pick.nullable() }),
  z.object({ action: z.literal("shared"), title: z.string().trim().min(2, "Nazwa: co najmniej 2 znaki").max(40), stake }),
  z.object({ action: z.literal("sharedJoin"), slip: id, leg: z.object({ event_id: ev, league, market_key: z.string().min(1).max(60), pick: z.string().min(1).max(40), odds: z.number().gt(1) }) }),
  z.object({ action: z.literal("sharedLeave"), slip: id }),
  z.object({ action: z.literal("sharedPlace"), slip: id, seen: z.number() }),
  z.object({ action: z.literal("pool"), league, days: z.number().int().min(1).max(60) }),
  z.object({ action: z.literal("poolTip"), pool: id, champion: ev, relegated: z.array(ev).max(6), scorer: ev.nullable() }),
  z.object({ action: z.literal("comment"), body: z.string().trim().min(1, "Napisz coś").max(500, "Najwyżej 500 znaków"), bet: id.nullable() }),
  z.object({ action: z.literal("uncomment"), comment: id }),
  z.object({ action: z.literal("react"), bet: id, emoji: z.string().refine((x) => EMOJI.includes(x)).nullable() }),
]);

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { id: g } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/.test(g) || !(await isMember(g, auth.user.id))) return jsonError(404, "Nie należysz do tej grupy");
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, parsed.error.issues[0]?.message ?? "Nieprawidłowe dane");
  const b = parsed.data, u = auth.user.id;
  try {
    switch (b.action) {
      case "round": await play.createRound(g, u, b.league); break;
      case "tips": await play.saveTips(g, u, b.round, b.tips); break;
      case "duel": await play.duelCreate(g, u, b); break;
      case "duelAnswer": await play.duelAnswer(g, u, b.duel, b.pick); break;
      case "shared": await play.sharedCreate(g, u, b.title, b.stake); break;
      case "sharedJoin": await play.sharedJoin(g, u, b.slip, b.leg, auth.settings); break;
      case "sharedLeave": await play.sharedLeave(g, u, b.slip); break;
      case "sharedPlace": await play.sharedPlace(g, u, b.slip, b.seen, auth.settings); break;
      case "pool": await play.poolCreate(g, u, b.league, b.days); break;
      case "poolTip": await play.poolTip(g, u, b.pool, b); break;
      case "comment": await play.comment(g, u, b.body, b.bet); break;
      case "uncomment": await play.removeComment(g, u, b.comment); break;
      case "react": await play.react(g, u, b.bet, b.emoji); break;
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return jsonError(err instanceof play.PlayError ? 400 : 502, (err as Error).message);
  }
}
