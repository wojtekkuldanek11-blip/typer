import { NextResponse } from "next/server";
import { requireUser, jsonError } from "@/lib/api";
import { isLeague } from "@/lib/leagues";
import { matchBundle } from "@/lib/service";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ league: string; id: string }> }) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { league, id } = await ctx.params;
  if (!isLeague(league) || !/^\d+$/.test(id)) return jsonError(400, "Zły adres meczu");
  try {
    const bundle = await matchBundle(league, id, auth.settings);
    if (!bundle) return jsonError(404, "Nie znaleziono meczu");
    return NextResponse.json(bundle);
  } catch (err) {
    return jsonError(502, `Błąd źródła danych: ${(err as Error).message}`);
  }
}
