import { NextResponse } from "next/server";
import { jsonError, requireUser } from "@/lib/api";
import { eventsForDays, leagueCalendar, leaders, leagueLogo, standings } from "@/lib/espn";
import { LEAGUE_BY_ID } from "@/lib/leagues";
import { attachOddsApi } from "@/lib/service";
import { dayKeyFromIso, dayRange } from "@/lib/util";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const l = LEAGUE_BY_ID[id];
  if (!l) return jsonError(404, "Nieznana liga");
  if (new URL(req.url).searchParams.get("part") === "strzelcy") {
    try { return NextResponse.json(await leaders(id)); } catch (err) { return jsonError(502, `ESPN nie podaje teraz strzelców: ${(err as Error).message}`); }
  }
  const errors: string[] = [];
  const today = dayKeyFromIso(new Date().toISOString());
  const cal = await leagueCalendar(id).catch(() => null);
  // najbliższe i ostatnie dni meczowe wg kalendarza ligi (przy braku kalendarza: tydzień w obie strony)
  const span = l.superCup ? 330 : 45; // superpuchar gra się raz w roku
  const next = cal ? dayRange(0, span).filter((d) => cal.has(d)).slice(0, l.cup ? 16 : 10) : dayRange(0, 7);
  const prev = cal ? dayRange(-span, 0).filter((d) => cal.has(d)).slice(l.cup ? -16 : -10) : dayRange(-7, 0);
  const [table, ev] = await Promise.all([
    l.cup ? [] : standings(id).catch((e) => { errors.push(`Tabela: ${(e as Error).message}`); return []; }),
    eventsForDays([id], [...new Set([...prev, ...next])], today),
  ]);
  const fixtures = ev.events.filter((e) => e.state === "pre" || e.state === "in");
  await attachOddsApi(fixtures, auth.settings, errors);
  return NextResponse.json({
    id, name: l.name, country: l.country, logo: leagueLogo(id), table, fixtures,
    results: ev.events.filter((e) => e.state === "post" || e.state === "void").reverse(),
    errors: [...errors, ...ev.errors], updatedAt: new Date().toISOString(),
  });
}
