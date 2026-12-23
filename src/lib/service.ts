import "server-only";
import { LEAGUE_BY_ID, LEAGUES } from "./leagues";
import { matchScore } from "./play-logic";
import { eventsForDays, findEvent, nextCupEvents, leagueTeams, parseDetail, playerNames, propBets, summary, teamSchedule, type TeamRef } from "./espn";
import { liveBlock, liveMarkets } from "./live-bets";
import { marketsDerived, marketsFromMain, marketsFromProps } from "./markets";
import { matchOddsApiEvent, oddsApiEnabled, oddsApiLeague, oddsFromOddsApi } from "./oddsapi";
import type { FavTeam, UserSettings } from "./settings";
import { DEFAULT_SETTINGS, sanitizeSettings } from "./settings";
import type { Market, MatchDetail, MatchEvent } from "./types";
import { dayKeyFromIso, dayRange } from "./util";

/* eslint-disable @typescript-eslint/no-explicit-any */

export async function loadSettings(sb: any, userId: string): Promise<UserSettings> {
  const { data } = await sb.from("profiles").select("settings").eq("id", userId).maybeSingle();
  return data ? sanitizeSettings(data.settings) : DEFAULT_SETTINGS;
}

export type View = "upcoming" | "live" | "results" | "all" | "cups" | "favorites";

export async function listEvents(view: View, settings: UserSettings, leagues?: string[]) {
  const ls = (leagues?.length ? leagues : settings.leagues).filter((l) => LEAGUE_BY_ID[l]);
  const today = dayKeyFromIso(new Date().toISOString());
  if (view === "cups") {
    const { events, errors } = await nextCupEvents(ls.filter((l) => LEAGUE_BY_ID[l].cup), dayRange(0, 45));
    await attachOddsApi(events, settings, errors);
    return { events, errors, updatedAt: new Date().toISOString() };
  }
  if (view === "favorites") {
    const fav = new Set(settings.favorites.map((t) => t.id));
    if (!fav.size) return { events: [], errors: [], updatedAt: new Date().toISOString() };
    const { events, errors } = await eventsForDays(favLeagues(settings.favorites), dayRange(-1, 7), today);
    const now = Date.now();
    const mine = events.filter((e) => (fav.has(e.home.id) || fav.has(e.away.id)) && (e.state === "pre" || e.state === "in" || (e.state === "post" && Date.parse(e.date) > now - 20 * 3600_000)));
    await attachOddsApi(mine, settings, errors);
    return { events: mine, errors, updatedAt: new Date().toISOString() };
  }
  const days =
    view === "upcoming" ? dayRange(0, 7) :
    view === "live" ? dayRange(-1, 0) :
    view === "results" ? dayRange(-3, 0) :
    dayRange(-1, 7);
  const { events, errors } = await eventsForDays(ls, days, today);
  const now = Date.now();
  let list = events;
  if (view === "upcoming") list = events.filter((e) => e.state === "pre" && Date.parse(e.date) > now - 3 * 3600_000);
  if (view === "live") list = events.filter((e) => e.state === "in");
  if (view === "results") list = events.filter((e) => e.state === "post" || e.state === "void").reverse();
  await attachOddsApi(list, settings, errors);
  return { events: list, errors, updatedAt: new Date().toISOString() };
}

/** Rozgrywki, w których może zagrać ulubiona drużyna: jej liga, puchary jej kraju i puchary europejskie. */
export function favLeagues(teams: Pick<FavTeam, "league">[]): string[] {
  const countries = new Set(teams.map((t) => LEAGUE_BY_ID[t.league]?.country));
  return LEAGUES.filter((l) => l.group === "Reprezentacje" ? countries.has(l.country) : l.id.startsWith("uefa.") || teams.some((t) => t.league === l.id) || (l.cup && countries.has(l.country))).map((l) => l.id);
}

export type SearchHit = TeamRef & { next: MatchEvent | null };
/** Szuka drużyn we wszystkich ligach i dokłada najbliższy mecz każdej z nich. */
export async function searchTeams(q: string): Promise<SearchHit[]> {
  const ids = LEAGUES.filter((l) => !l.cup).map((l) => l.id).sort((a, b) => Number(a.startsWith("uefa.")) - Number(b.startsWith("uefa.")));
  const lists = await Promise.all(ids.map((l) => leagueTeams(l).catch(() => [] as TeamRef[])));
  const seen = new Map<string, { t: TeamRef; s: number }>();
  for (const t of lists.flat()) {
    const s = Math.max(matchScore(q, t.name), matchScore(q, t.short));
    if (s > 0 && !seen.has(t.id)) seen.set(t.id, { t, s });
  }
  const top = [...seen.values()].sort((a, b) => b.s - a.s || a.t.name.localeCompare(b.t.name)).slice(0, 6).map((x) => x.t);
  if (!top.length) return [];
  const { events } = await eventsForDays(favLeagues(top), dayRange(-1, 7), dayKeyFromIso(new Date().toISOString()));
  return Promise.all(top.map(async (t) => {
    const near = events.find((e) => (e.state === "in" || e.state === "pre") && (e.home.id === t.id || e.away.id === t.id));
    const next = near ?? (await teamSchedule(t.league, t.id).then((s) => s.fixtures[0] ?? null).catch(() => null));
    return { ...t, next };
  }));
}

/** Dla meczów bez kursów DraftKings – kursy europejskich bukmacherów z The Odds API (jeśli włączone). */
export async function attachOddsApi(events: MatchEvent[], settings: UserSettings, errors: string[]) {
  if (!oddsApiEnabled()) return;
  const need = new Map<string, MatchEvent[]>();
  for (const e of events) {
    if (e.state !== "pre" || e.odds?.home) continue;
    if (!settings.oddsApiLeagues.includes(e.league)) continue;
    const key = LEAGUE_BY_ID[e.league]?.oddsApiKey;
    if (!key) continue;
    if (!need.has(key)) need.set(key, []);
    need.get(key)!.push(e);
  }
  await Promise.all(
    [...need.entries()].map(async ([sportKey, list]) => {
      try {
        const res = await oddsApiLeague(sportKey);
        if (!res) return;
        for (const e of list) {
          const hit = matchOddsApiEvent(e, res.data.events);
          const odds = hit ? oddsFromOddsApi(e, hit) : null;
          if (odds) e.odds = odds;
        }
      } catch (err: any) {
        errors.push(err.message ?? String(err));
      }
    }),
  );
}

export type MatchBundle = {
  event: MatchEvent;
  detail: MatchDetail | null;
  markets: Market[];
  marketsNote: string | null;
  updatedAt: string;
};

/** Mecz + szczegóły + wszystkie dostępne rynki z prawdziwymi kursami. */
export async function matchBundle(league: string, id: string, settings: UserSettings, kickoff?: string, fresh = false): Promise<MatchBundle | null> {
  const [event, raw] = await Promise.all([
    findEvent(league, id, kickoff, fresh),
    summary(league, id, fresh).catch(() => null),
  ]);
  if (!event) return null;
  const detail = raw ? parseDetail(raw, event) : null;
  let markets: Market[] = [];
  let marketsNote: string | null = null;

  if (event.state === "pre") {
    const errors: string[] = [];
    if (!event.odds?.home) await attachOddsApi([event], settings, errors);
    markets = marketsFromMain(event, event.odds);
    try {
      const props = await propBets(league, id, fresh);
      if (props.length) {
        const names = await playerNames(league, event, raw);
        markets = markets.concat(marketsFromProps(event, props, names));
      }
    } catch (err: any) {
      errors.push(err.message ?? String(err));
    }
    if (settings.showDerived) markets = markets.concat(marketsDerived(event, markets));
    markets = sortMarkets(markets);
    if (!markets.length) {
      marketsNote = oddsApiEnabled() || !LEAGUE_BY_ID[league]?.oddsApiKey
        ? "Żaden dostawca nie podaje jeszcze kursów na ten mecz."
        : "DraftKings nie wycenia tego meczu. Dodaj klucz ODDS_API_KEY i włącz tę ligę w Ustawieniach, aby pobrać kursy europejskich bukmacherów.";
    }
    if (errors.length) marketsNote = [marketsNote, ...errors].filter(Boolean).join(" · ");
  } else if (event.state === "in") {
    markets = liveMarkets(event);
    const why = liveBlock(event);
    if (why || !markets.length) marketsNote = `${why ?? "Brak kursów na żywo"}.${/zamknięte/.test(why ?? "") ? "" : " Gdy kursy wrócą, pokażą się tutaj same."}`;
  } else {
    marketsNote = "Mecz zakończony.";
  }
  return { event, detail, markets, marketsNote, updatedAt: new Date().toISOString() };
}

const GROUP_ORDER = ["Wynik", "Gole", "Połowy", "Drużyny", "Strzelcy", "Zawodnicy", "Rożne"];
const KEY_ORDER = ["1X2", "DC", "DNB", "HANDICAP", "OU", "BTTS", "BTTS_OR_O25", "FIRST_TEAM", "HT_1X2", "SH_1X2", "HT_OU", "CS"];
function sortMarkets(list: Market[]): Market[] {
  const k = (m: Market) => {
    const i = KEY_ORDER.indexOf(m.code);
    return GROUP_ORDER.indexOf(m.group) * 100 + (i < 0 ? 50 : i);
  };
  return [...list].sort((a, b) => k(a) - k(b));
}
