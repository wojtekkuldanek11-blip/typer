import { after, NextResponse } from "next/server";
import { requireUser, jsonError } from "@/lib/api";
import { notifyFriendsBet } from "@/lib/notify";
import { PlaceBetSchema, placeBet } from "@/lib/bets";

/** zakład na żywo czeka kilka sekund przed przyjęciem */
export const maxDuration = 30;

export async function POST(req: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const parsed = PlaceBetSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Nieprawidłowy kupon: " + parsed.error.issues[0]?.message);
  try {
    const res = await placeBet(auth.user.id, parsed.data, auth.settings);
    if (!res.ok) return jsonError(res.status, res.error, { changed: res.changed });
    after(() => notifyFriendsBet(auth.user.id, res.betId).catch(() => null));
    return NextResponse.json({ betId: res.betId });
  } catch (err) {
    return jsonError(502, `Nie udało się sprawdzić kursów: ${(err as Error).message}`);
  }
}
