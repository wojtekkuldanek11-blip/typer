import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api";
import { leagueCalendar, leagueLogo } from "@/lib/espn";
import { LEAGUES, flagUrl } from "@/lib/leagues";

export const dynamic = "force-dynamic";

/** Lista lig z logo (ESPN) i flagą – do menu bocznego. */
export async function GET() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  await Promise.allSettled(LEAGUES.map((l) => leagueCalendar(l.id)));
  return NextResponse.json(
    LEAGUES.map((l) => ({ id: l.id, name: l.name, country: l.country, flag: flagUrl(l.flag), logo: leagueLogo(l.id), active: auth.settings.leagues.includes(l.id) })),
  );
}
