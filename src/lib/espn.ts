import "server-only";
import { LEAGUE_BY_ID } from "./leagues";
import type { CardEvent, GoalEvent, MainOdds, MatchDetail, MatchEvent, PlayerLine, Team } from "./types";
import { americanToDecimal, dayKeyFromIso, daysBetween } from "./util";
import { regulationScore } from "./grading";

const SITE = "https://site.api.espn.com/apis/site/v2/sports/soccer";
const CORE = "https://sports.core.api.espn.com/v2/sports/soccer/leagues";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Json = any;

export class SourceError extends Error {
  constructor(public source: string, message: string) {
    super(`${source}: ${message}`);
  }
}

async function getJson(url: string, revalidate: number): Promise<Json> {
  const res = await fetch(url, { next: { revalidate }, headers: { accept: "application/json" } });
  if (!res.ok) throw new SourceError("ESPN", `HTTP ${res.status} dla ${url.replace(/\?.*/, "")}`);
  return res.json();
}

/* ---------------- Kalendarz ligi (które dni mają mecze) ---------------- */

const calendarMemo = new Map<string, { at: number; days: Set<string> | null }>();
const logoMemo = new Map<string, string>();

function rememberLogo(league: string, data: Json) {
  const logos: Json[] = data?.leagues?.[0]?.logos ?? [];
  const dark = logos.find((l) => (l.rel ?? []).includes("dark"))?.href ?? logos[0]?.href;
  if (typeof dark === "string" && dark.startsWith("https://")) logoMemo.set(league, dark);
}

export function leagueLogo(league: string): string | null {
  return logoMemo.get(league) ?? null;
}

export async function leagueCalendar(league: string): Promise<Set<string> | null> {
  const memo = calendarMemo.get(league);
  if (memo && Date.now() - memo.at < 6 * 3600_000) return memo.days;
  const data = await getJson(`${SITE}/${league}/scoreboard`, 6 * 3600);
  rememberLogo(league, data);
  const cal: Json[] = data?.leagues?.[0]?.calendar ?? [];
  const days = new Set<string>();
  for (const c of cal) {
    if (typeof c === "string") days.add(c.slice(0, 10).replace(/-/g, ""));
    else if (c?.entries) for (const en of c.entries) addRange(days, en.startDate, en.endDate);
    else if (c?.startDate) addRange(days, c.startDate, c.endDate);
  }
  const result = days.size ? days : null;
  calendarMemo.set(league, { at: Date.now(), days: result });
  return result;
}

function addRange(set: Set<string>, start?: string, end?: string) {
  if (!start) return;
  for (const d of daysBetween(start.slice(0, 10), (end ?? start).slice(0, 10), 60)) set.add(d);
}

/* ---------------- Normalizacja meczu ---------------- */

function oddsNode(node: Json): string | number | undefined {
  return node?.current?.odds ?? node?.close?.odds ?? node?.open?.odds;
}

export function parseMainOdds(comp: Json): MainOdds | null {
  const o = (comp?.odds ?? []).find((x: Json) => x?.provider) ?? comp?.odds?.[0];
  if (!o) return null;
  const home = americanToDecimal(oddsNode(o.moneyline?.home) ?? o.homeTeamOdds?.moneyLine);
  const away = americanToDecimal(oddsNode(o.moneyline?.away) ?? o.awayTeamOdds?.moneyLine);
  const draw = americanToDecimal(oddsNode(o.moneyline?.draw) ?? o.drawOdds?.moneyLine);
  let total: MainOdds["total"] = null;
  const overNode = o.total?.over?.current ?? o.total?.over?.close ?? o.total?.over?.open;
  const underNode = o.total?.under?.current ?? o.total?.under?.close ?? o.total?.under?.open;
  const line = parseFloat(String(overNode?.line ?? "").replace(/^[ou]/, "")) || Number(o.overUnder);
  const over = americanToDecimal(overNode?.odds ?? o.overOdds);
  const under = americanToDecimal(underNode?.odds ?? o.underOdds);
  if (Number.isFinite(line) && line > 0 && over && under) total = { line, over, under };
  let spread: MainOdds["spread"] = null;
  const sh = o.pointSpread?.home?.current ?? o.pointSpread?.home?.close ?? o.pointSpread?.home?.open;
  const sa = o.pointSpread?.away?.current ?? o.pointSpread?.away?.close ?? o.pointSpread?.away?.open;
  const sLine = parseFloat(String(sh?.line ?? ""));
  const sHome = americanToDecimal(sh?.odds), sAway = americanToDecimal(sa?.odds);
  if (Number.isFinite(sLine) && sHome && sAway && Math.abs(parseFloat(String(sa?.line)) + sLine) < 0.01) spread = { line: sLine, home: sHome, away: sAway };
  if (!home && !away && !draw && !total) return null;
  return { source: `${o.provider?.displayName ?? o.provider?.name ?? "Bukmacher"} (ESPN)`, home, draw, away, total, spread };
}

function team(c: Json): Team {
  const t = c?.team ?? {};
  const raw = typeof c?.score === "object" && c?.score ? c.score.value ?? c.score.displayValue : c?.score;
  const score = raw === undefined || raw === null || raw === "" ? null : Number(raw);
  return {
    id: String(t.id ?? ""),
    name: t.displayName ?? t.name ?? "?",
    short: t.shortDisplayName ?? t.abbreviation ?? t.displayName ?? "?",
    abbr: t.abbreviation ?? "",
    logo: t.logo ?? t.logos?.[0]?.href ?? null,
    score: Number.isFinite(score) ? score : null,
    form: c?.form,
    color: /^[0-9a-f]{6}$/i.test(t.color ?? "") ? t.color : null,
  };
}

const VOID_STATUS = /POSTPONED|CANCELED|CANCELLED|ABANDONED|FORFEIT/;

export function normalizeEvent(e: Json, league: string, day?: string): MatchEvent {
  const comp = e?.competitions?.[0] ?? {};
  const status = comp.status ?? e.status ?? {};
  const type = status.type ?? {};
  const cs: Json[] = comp.competitors ?? [];
  const homeC = cs.find((c) => c.homeAway === "home") ?? cs[0];
  const awayC = cs.find((c) => c.homeAway === "away") ?? cs[1];
  const details: Json[] = comp.details ?? [];
  const goals: GoalEvent[] = details
    .filter((d) => d.scoringPlay && !d.shootout)
    .map((d) => {
      const p = d.athletesInvolved?.[0] ?? {};
      return {
        minute: d.clock?.displayValue ?? "",
        teamId: String(d.team?.id ?? ""),
        playerId: p.id ? String(p.id) : null,
        player: p.displayName ?? p.shortName ?? "",
        ownGoal: !!d.ownGoal,
        penalty: !!d.penaltyKick,
      };
    });
  const cards: CardEvent[] = details
    .filter((d) => d.redCard || d.yellowCard)
    .map((d) => ({
      minute: d.clock?.displayValue ?? "",
      teamId: String(d.team?.id ?? ""),
      player: d.athletesInvolved?.[0]?.displayName ?? "",
      red: !!d.redCard,
    }));
  const name: string = type.name ?? "";
  const state = VOID_STATUS.test(name) ? "void" : (type.state as MatchEvent["state"]) ?? "pre";
  return {
    id: String(e.id),
    league,
    leagueName: LEAGUE_BY_ID[league]?.name ?? league,
    leagueLogo: logoMemo.get(league) ?? null,
    date: e.date ?? comp.date,
    day: day ?? dayKeyFromIso(e.date ?? comp.date),
    state,
    statusName: name,
    statusDetail: type.shortDetail ?? type.detail ?? "",
    clock: status.displayClock ?? "",
    completed: !!type.completed && state === "post",
    home: team(homeC),
    away: team(awayC),
    goals,
    cards,
    odds: parseMainOdds(comp),
    venue: comp.venue?.fullName,
  };
}

/* ---------------- Listy meczów ---------------- */

export async function scoreboardDay(league: string, day: string, revalidate: number): Promise<MatchEvent[]> {
  const data = await getJson(`${SITE}/${league}/scoreboard?dates=${day}`, revalidate);
  rememberLogo(league, data);
  return (data?.events ?? []).map((e: Json) => normalizeEvent(e, league, day));
}

export type FetchReport = { events: MatchEvent[]; errors: string[] };

/** Pobiera mecze z lig dla podanych dni (klucze ESPN YYYYMMDD). Dni bez meczów (wg kalendarza) są pomijane. */
export async function eventsForDays(leagues: string[], days: string[], today: string): Promise<FetchReport> {
  const errors: string[] = [];
  const tasks: Promise<MatchEvent[]>[] = [];
  const calendars = await Promise.all(
    leagues.map((l) =>
      leagueCalendar(l).catch((err) => {
        errors.push(`${LEAGUE_BY_ID[l]?.name ?? l}: ${err.message}`);
        return undefined;
      }),
    ),
  );
  leagues.forEach((league, i) => {
    const cal = calendars[i];
    if (cal === undefined) return;
    for (const d of days) {
      if (cal && !cal.has(d)) continue;
      const ttl = d === today ? 15 : d < today ? 300 : 120;
      tasks.push(
        scoreboardDay(league, d, ttl).catch((err) => {
          errors.push(`${LEAGUE_BY_ID[league]?.name ?? league} ${d}: ${err.message}`);
          return [];
        }),
      );
    }
  });
  const lists = await Promise.all(tasks);
  const byId = new Map<string, MatchEvent>();
  for (const e of lists.flat()) byId.set(e.id, e);
  return { events: [...byId.values()].sort((a, b) => a.date.localeCompare(b.date)), errors };
}

/** Jeden mecz z tablicy wyników (szuka w dniu meczu i sąsiednich). */
export async function findEvent(league: string, id: string, kickoffIso?: string): Promise<MatchEvent | null> {
  const days: string[] = [];
  if (kickoffIso) {
    const t = Date.parse(kickoffIso);
    for (const off of [0, -1, 1]) days.push(dayKeyFromIso(new Date(t + off * 86400_000).toISOString()));
  } else {
    const s = await summary(league, id).catch(() => null);
    const date = s?.header?.competitions?.[0]?.date;
    if (date) return findEvent(league, id, date);
    return null;
  }
  for (const d of [...new Set(days)]) {
    const list = await scoreboardDay(league, d, 15).catch(() => []);
    const hit = list.find((e) => e.id === id);
    if (hit) return hit;
  }
  return null;
}

/* ---------------- Szczegóły meczu ---------------- */

export async function summary(league: string, id: string): Promise<Json> {
  return getJson(`${SITE}/${league}/summary?event=${id}`, 15);
}

const TEAM_STATS: [string, string][] = [
  ["possessionPct", "Posiadanie piłki %"],
  ["totalShots", "Strzały"],
  ["shotsOnTarget", "Strzały celne"],
  ["wonCorners", "Rzuty rożne"],
  ["foulsCommitted", "Faule"],
  ["offsides", "Spalone"],
  ["yellowCards", "Żółte kartki"],
  ["redCards", "Czerwone kartki"],
  ["saves", "Obrony bramkarza"],
  ["totalPasses", "Podania"],
  ["accuratePasses", "Celne podania"],
  ["totalTackles", "Odbiory"],
];

const TIMELINE_LABEL: Record<string, string> = {
  kickoff: "Początek meczu",
  halftime: "Koniec 1. połowy",
  "start-2nd-half": "Początek 2. połowy",
  "end-regular-time": "Koniec regulaminowego czasu",
  "end-of-game": "Koniec meczu",
  "full-time": "Koniec meczu",
  "yellow-card": "Żółta kartka",
  "red-card": "Czerwona kartka",
  substitution: "Zmiana",
  "penalty---saved": "Rzut karny obroniony",
  "penalty---missed": "Rzut karny niewykorzystany",
  "own-goal": "Gol samobójczy",
};

function timelineType(t: string): string {
  if (TIMELINE_LABEL[t]) return t;
  if (t.includes("goal") || t.includes("penalty---scored")) return "goal";
  if (t.includes("red")) return "red-card";
  if (t.includes("yellow")) return "yellow-card";
  return t;
}

export function parseDetail(raw: Json, event: MatchEvent): MatchDetail {
  const comp = raw?.header?.competitions?.[0] ?? {};
  const hc = (comp.competitors ?? []).find((c: Json) => c.homeAway === "home");
  const ac = (comp.competitors ?? []).find((c: Json) => c.homeAway === "away");
  const ls = (c: Json) => (c?.linescores ?? []).map((x: Json) => Number(x.displayValue ?? x.value));
  const hl = ls(hc), al = ls(ac);
  const halftime = hl.length >= 1 && al.length >= 1 && Number.isFinite(hl[0]) && Number.isFinite(al[0])
    ? { home: hl[0], away: al[0] } : null;

  const regulation = regulationScore(event);

  const timeline = (raw?.keyEvents ?? []).map((k: Json) => {
    const type = timelineType(String(k.type?.type ?? k.type?.text ?? "").toLowerCase());
    const parts: Json[] = k.participants ?? [];
    return {
      minute: k.clock?.displayValue ?? "",
      type,
      text: k.text ?? k.shortText ?? "",
      teamId: k.team?.id ? String(k.team.id) : null,
      player: parts.map((p) => p.athlete?.displayName).filter(Boolean).join(" ↔ ") || null,
    };
  });

  const bt: Json[] = raw?.boxscore?.teams ?? [];
  const sHome = bt.find((t) => t.homeAway === "home") ?? bt[0];
  const sAway = bt.find((t) => t.homeAway === "away") ?? bt[1];
  const statOf = (t: Json, n: string) => (t?.statistics ?? []).find((s: Json) => s.name === n)?.displayValue;
  const teamStats = TEAM_STATS.flatMap(([key, label]) => {
    const h = statOf(sHome, key), a = statOf(sAway, key);
    if (h === undefined || a === undefined) return [];
    return [{ label, home: String(h), away: String(a), homeNum: parseFloat(h) || 0, awayNum: parseFloat(a) || 0 }];
  });

  let hasPlayerStats = false;
  const lineups = (raw?.rosters ?? []).map((r: Json) => {
    const teamId = String(r.team?.id ?? "");
    const players: PlayerLine[] = (r.roster ?? [])
      .filter((p: Json) => p.athlete?.id)
      .map((p: Json) => {
        const stats: Record<string, number> = {};
        for (const s of p.stats ?? []) if (s?.name) stats[s.name] = Number(s.value ?? s.displayValue) || 0;
        if (Object.keys(stats).length) hasPlayerStats = true;
        const subbedIn = typeof p.subbedIn === "object" ? !!p.subbedIn?.didSub : !!p.subbedIn || (stats.subIns ?? 0) > 0;
        return {
          id: String(p.athlete.id),
          name: p.athlete.displayName ?? p.athlete.fullName ?? "?",
          teamId,
          starter: !!p.starter,
          subbedIn,
          played: !!p.starter || subbedIn,
          position: p.position?.abbreviation ?? "",
          stats,
        };
      });
    return { teamId, formation: r.formation ?? null, players };
  });

  const ch = statOf(sHome, "wonCorners"), ca = statOf(sAway, "wonCorners");
  const corners = ch !== undefined && ca !== undefined && Number.isFinite(Number(ch)) && Number.isFinite(Number(ca)) ? { home: Number(ch), away: Number(ca) } : null;
  return { event, halftime, regulation, timeline, teamStats, lineups, hasPlayerStats, corners };
}

/* ---------------- Kursy DraftKings na zakłady dodatkowe ---------------- */

export type PropItem = {
  type: string;
  athleteId: string | null;
  teamId: string | null;
  odds: number;
  target: number | null;
};

export async function propBets(league: string, id: string): Promise<PropItem[]> {
  const items: PropItem[] = [];
  let page = 1, pages = 1;
  do {
    const url = `${CORE}/${league}/events/${id}/competitions/${id}/odds/100/propBets?lang=en&region=us&limit=1000&page=${page}`;
    let data: Json;
    try {
      data = await getJson(url, 120);
    } catch (err) {
      if (page === 1 && err instanceof SourceError && /HTTP 404/.test(err.message)) return [];
      throw err;
    }
    pages = Math.min(Number(data?.pageCount) || 1, 4);
    for (const it of data?.items ?? []) {
      const cur = it.current ?? it.open ?? {};
      const odds = Number(cur.over?.decimal ?? cur.over?.value);
      if (!Number.isFinite(odds) || odds <= 1.001) continue;
      const aid = String(it.athlete?.$ref ?? "").match(/athletes\/(\d+)/)?.[1] ?? null;
      const tid = String(it.team?.$ref ?? "").match(/teams\/(\d+)/)?.[1] ?? null;
      const target = cur.target?.value ?? null;
      items.push({ type: String(it.type?.name ?? ""), athleteId: aid, teamId: tid, odds: Math.round(odds * 100) / 100, target: target === null ? null : Number(target) });
    }
    page++;
  } while (page <= pages);
  return items;
}

/** Nazwy zawodników obu drużyn (ze składu meczowego albo kadry). */
export async function playerNames(league: string, event: MatchEvent, raw?: Json): Promise<Map<string, { name: string; teamId: string; position: string }>> {
  const map = new Map<string, { name: string; teamId: string; position: string }>();
  for (const r of raw?.rosters ?? []) {
    const teamId = String(r.team?.id ?? "");
    for (const p of r.roster ?? []) {
      if (p.athlete?.id) map.set(String(p.athlete.id), { name: p.athlete.displayName, teamId, position: p.position?.abbreviation ?? "" });
    }
  }
  for (const t of [event.home, event.away]) {
    if ([...map.values()].some((v) => v.teamId === t.id)) continue;
    try {
      const data = await getJson(`${SITE}/${league}/teams/${t.id}/roster`, 6 * 3600);
      let list: Json[] = data?.athletes ?? [];
      if (list.length && list[0]?.items) list = list.flatMap((g: Json) => g.items ?? []);
      for (const a of list) if (a?.id) map.set(String(a.id), { name: a.displayName ?? a.fullName, teamId: t.id, position: a.position?.abbreviation ?? "" });
    } catch {
      /* brak kadry – zawodnicy tej drużyny nie będą dostępni */
    }
  }
  return map;
}
