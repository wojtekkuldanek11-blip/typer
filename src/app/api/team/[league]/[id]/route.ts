import { NextResponse } from "next/server";
import { jsonError, requireUser } from "@/lib/api";
import { standings, teamSchedule } from "@/lib/espn";
import { isLeague, LEAGUE_BY_ID } from "@/lib/leagues";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ league: string; id: string }> }) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { league, id } = await ctx.params;
  if (!isLeague(league) || !/^\d{1,9}$/.test(id)) return jsonError(404, "Nie ma takiej drużyny");
  try {
    const [s, table] = await Promise.all([teamSchedule(league, id), LEAGUE_BY_ID[league].cup ? [] : standings(league).catch(() => [])]);
    const group = table.find((g) => g.rows.some((r) => r.teamId === id));
    const i = group?.rows.findIndex((r) => r.teamId === id) ?? -1;
    // fragment tabeli: drużyna i jej sąsiedzi
    const near = group && i >= 0 ? group.rows.slice(Math.max(0, Math.min(i - 2, group.rows.length - 5)), Math.max(5, i + 3)) : [];
    return NextResponse.json({ league, ...s, row: group && i >= 0 ? group.rows[i] : null, near, updatedAt: new Date().toISOString() });
  } catch (err) {
    return jsonError(502, `Nie udało się pobrać danych drużyny: ${(err as Error).message}`);
  }
}
