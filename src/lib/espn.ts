import "server-only";
import { liveBlock } from "./live-bets";
import { LEAGUE_BY_ID, roundName } from "./leagues";
import type { CardEvent, CommentaryItem, GoalEvent, MainOdds, MatchDetail, MatchEvent, PastGame, PitchEvent, PitchKind, PlayerLine, StandingGroup, StandingRow, Team } from "./types";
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

/** revalidate = 0: bez pamięci podręcznej (gdy od świeżości zależą monety: stawianie, wykup, gole). */
/** Przy wielu ligach naraz: najwyżej 24 zapytania jednocześnie i 9 s na odpowiedź, żeby jedna wolna liga nie blokowała reszty. */
let running = 0;
const waiting: (() => void)[] = [];
async function getJson(url: string, revalidate: number): Promise<Json> {
  if (running >= 24) await new Promise<void>((go) => waiting.push(go));
  else running++;
  try {
    return await loadJson(url, revalidate);
  } finally {
    const next = waiting.shift();
    if (next) next(); else running--;
  }
}

async function loadJson(url: string, revalidate: number): Promise<Json> {
  const res = await fetch(url, { signal: AbortSignal.timeout(9000), ...(revalidate > 0 ? { next: { revalidate } } : { cache: "no-store" as const }), headers: { accept: "application/json" } });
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
    else if (c?.entries) for (const en of c.entries) addEntry(days, en);
    else if (c?.startDate) addEntry(days, c);
  }
  const result = days.size ? days : null;
  calendarMemo.set(league, { at: Date.now(), days: result });
  return result;
}

function addRange(set: Set<string>, start?: string, end?: string) {
  if (!start) return;
  for (const d of daysBetween(start.slice(0, 10), (end ?? start).slice(0, 10), 370)) set.add(d);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * Runda w pucharach ma szerokie ramy (np. 4 miesiące), a opis mówi, kiedy naprawdę są mecze: "Dec 1-Jan 26", "Feb 3".
 * Bierzemy opis z zapasem jednego dnia, a gdy nie da się go odczytać – całe ramy.
 */
export function calendarEntryRange(en: { startDate?: string; endDate?: string; detail?: string }): [string, string] | null {
  if (!en?.startDate) return null;
  const whole: [string, string] = [en.startDate.slice(0, 10), (en.endDate ?? en.startDate).slice(0, 10)];
  const m = String(en.detail ?? "").match(/^([A-Z][a-z]{2}) (\d{1,2})(?:\s*-\s*(?:([A-Z][a-z]{2}) )?(\d{1,2}))?$/);
  if (!m || !MONTHS.includes(m[1]) || (m[3] && !MONTHS.includes(m[3]))) return whole;
  const y = Number(whole[0].slice(0, 4)), sm = Number(whole[0].slice(5, 7)) - 1;
  const at = (mon: string, day: string) => { const i = MONTHS.indexOf(mon); return Date.UTC(i < sm - 1 ? y + 1 : y, i, Number(day)); };
  const a = at(m[1], m[2]), b = m[4] ? at(m[3] ?? m[1], m[4]) : a;
  if (b < a) return whole;
  const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
  return [iso(a - 86400_000), iso(b + 86400_000)];
}

function addEntry(set: Set<string>, en: Json) {
  const r = calendarEntryRange(en);
  if (r) addRange(set, r[0], r[1]);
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
  const at = (n: Json) => americanToDecimal(n?.open?.odds);
  const sameLine = total && parseFloat(String(o.total?.over?.open?.line ?? "").replace(/^[ou]/, "")) === total.line;
  const open = { home: at(o.moneyline?.home), draw: at(o.moneyline?.draw), away: at(o.moneyline?.away), over: sameLine ? at(o.total?.over) : null, under: sameLine ? at(o.total?.under) : null };
  return { source: `${o.provider?.displayName ?? o.provider?.name ?? "Bukmacher"} (ESPN)`, home, draw, away, total, spread, ...(Object.values(open).some(Boolean) ? { open } : {}) };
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

/** Kursy live: wyłącznie pola „current”. Gdy bukmacher zawiesi rynek („OFF”), zwracamy null. */
export function parseLiveOdds(comp: Json): MainOdds | null {
  const o = (comp?.odds ?? []).find((x: Json) => x?.provider) ?? comp?.odds?.[0];
  const cur = (n: Json) => americanToDecimal(n?.current?.odds);
  let home = cur(o?.moneyline?.home), away = cur(o?.moneyline?.away), draw = cur(o?.moneyline?.draw);
  // Przy wyraźnym prowadzeniu bukmacher zdejmuje kurs na faworyta, a zostawia dwa pozostałe.
  // Jeśli są to kursy „prawie niemożliwe” (razem poniżej 25%), szansa faworyta to po prostu reszta.
  const rest = (a: number | null, b: number | null) => (a && b && 1 / a + 1 / b < 0.25 ? 1 / (1 - 1 / a - 1 / b) : null);
  const implied = !home || !away || !draw;
  home ??= rest(draw, away);
  away ??= rest(draw, home);
  draw ??= rest(home, away);
  if (!home || !away || !draw) return null;
  const line = parseFloat(String(o.total?.over?.current?.line ?? "").replace(/^[ou]/, ""));
  const over = cur(o.total?.over), under = cur(o.total?.under);
  return {
    source: `${o.provider?.displayName ?? o.provider?.name ?? "Bukmacher"} (ESPN)`, home, draw, away,
    total: Number.isFinite(line) && line > 0 && over && under ? { line, over, under } : null,
    ...(implied ? { implied: true } : {}),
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
  const ev: MatchEvent = {
    id: String(e.id),
    league,
    leagueName: LEAGUE_BY_ID[league]?.name ?? league,
    leagueLogo: logoMemo.get(league) ?? null,
    ...(LEAGUE_BY_ID[league]?.cup ? { round: roundName(e.season?.slug) } : {}),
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
    ...(state === "in" ? { liveOdds: parseLiveOdds(comp) } : {}),
    venue: comp.venue?.fullName,
  };
  if (state === "in") ev.liveClosed = liveBlock(ev);
  return ev;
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

/**
 * Najbliższa kolejka każdego pucharu, także za kilka tygodni. Kalendarz podaje tylko ramy rundy,
 * więc sprawdzamy kolejne dni po kilka naraz, aż trafimy na mecze (wyniki szukania są pamiętane 3 godziny).
 */
export async function nextCupEvents(leagues: string[], days: string[], load = scoreboardDay, calendar = leagueCalendar): Promise<FetchReport> {
  const errors: string[] = [];
  const lists = await Promise.all(
    leagues.map(async (l) => {
      try {
        const cal = await calendar(l);
        if (!cal) return [];
        const todo = days.filter((d) => cal.has(d)).slice(0, 30);
        for (let i = 0; i < todo.length; i += 6) {
          const batch = todo.slice(i, i + 6);
          const got = await Promise.all(batch.map((d) => load(l, d, 3 * 3600)));
          const hit = got.findIndex((evs) => evs.some((e) => e.state === "pre"));
          // świeże kursy tylko dla znalezionego dnia
          if (hit >= 0) return (await load(l, batch[hit], 60)).filter((e) => e.state === "pre");
        }
      } catch (err) {
        errors.push(`${LEAGUE_BY_ID[l]?.name ?? l}: ${(err as Error).message}`);
      }
      return [];
    }),
  );
  return { events: lists.flat().sort((a, b) => a.date.localeCompare(b.date)), errors };
}

/** Jeden mecz z tablicy wyników (szuka w dniu meczu i sąsiednich). */
export async function findEvent(league: string, id: string, kickoffIso?: string, fresh = false): Promise<MatchEvent | null> {
  const days: string[] = [];
  if (kickoffIso) {
    const t = Date.parse(kickoffIso);
    for (const off of [0, -1, 1]) days.push(dayKeyFromIso(new Date(t + off * 86400_000).toISOString()));
  } else {
    const s = await summary(league, id, fresh).catch(() => null);
    const date = s?.header?.competitions?.[0]?.date;
    if (date) return findEvent(league, id, date, fresh);
    return null;
  }
  for (const d of [...new Set(days)]) {
    const list = await scoreboardDay(league, d, fresh ? 0 : 15).catch(() => []);
    const hit = list.find((e) => e.id === id);
    if (hit) return hit;
  }
  return null;
}

/* ---------------- Szczegóły meczu ---------------- */

export async function summary(league: string, id: string, fresh = false): Promise<Json> {
  return getJson(`${SITE}/${league}/summary?event=${id}`, fresh ? 0 : 15);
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
  return { event, halftime, regulation, timeline, teamStats, lineups, hasPlayerStats, corners, ...parsePlays(raw, event), ...parseHistory(raw) };
}

/* ---------------- Boisko, relacja, historia spotkań ---------------- */

const PLAY_PL: Record<string, string> = {
  kickoff: "Początek meczu", halftime: "Przerwa", "start-2nd-half": "Początek 2. połowy", "end-regular-time": "Koniec regulaminowego czasu",
  "full-time": "Koniec meczu", "end-of-game": "Koniec meczu",
  foul: "Faul", "corner-awarded": "Rzut rożny", offside: "Spalony", handball: "Zagranie ręką",
  "shot-on-target": "Strzał obroniony", "shot-off-target": "Strzał niecelny", "shot-blocked": "Strzał zablokowany",
  "shot-hit-woodwork": "Strzał w słupek lub poprzeczkę", "yellow-card": "Żółta kartka", "red-card": "Czerwona kartka",
  substitution: "Zmiana", "start-delay": "Przerwa w grze", "end-delay": "Wznowienie gry",
  "own-goal": "Gol samobójczy", "penalty---saved": "Rzut karny obroniony", "penalty---missed": "Rzut karny niewykorzystany",
};

function playLabel(t: string): string | null {
  if (PLAY_PL[t]) return PLAY_PL[t];
  if (t.includes("penalty---scored")) return "Gol z rzutu karnego";
  if (t === "goal---header") return "Gol głową";
  if (t === "goal---free-kick") return "Gol z rzutu wolnego";
  if (t.startsWith("goal")) return "Gol";
  if (t.startsWith("var")) return "Analiza VAR";
  if (t.includes("red")) return "Czerwona kartka";
  if (t.includes("yellow")) return "Żółta kartka";
  if (t.includes("woodwork") || t.includes("post") || t.includes("bar")) return "Strzał w słupek lub poprzeczkę";
  return null;
}

function pitchKind(t: string): PitchKind | null {
  if (t === "own-goal") return null; // układ współrzędnych przy samobójach nie jest jednoznaczny
  if (t.startsWith("goal") || t.includes("penalty---scored")) return "goal";
  if (t === "shot-on-target" || t === "penalty---saved") return "on";
  if (t === "shot-off-target" || t === "penalty---missed" || t.includes("woodwork")) return "off";
  if (t === "shot-blocked") return "blocked";
  if (t === "foul" || t === "handball") return "foul";
  if (t === "corner-awarded") return "corner";
  if (t === "offside") return "offside";
  if (t.includes("red")) return "red";
  if (t.includes("yellow")) return "yellow";
  return null;
}

/** Relacja i zdarzenia na boisku. ESPN podaje pozycję z perspektywy drużyny (0 = własna bramka, 100 = bramka rywala). */
export function parsePlays(raw: Json, event: MatchEvent): { pitch: PitchEvent[]; commentary: CommentaryItem[] } {
  const sideOf = (t: Json): "home" | "away" | null => {
    if (!t) return null;
    if (t.id) return String(t.id) === event.home.id ? "home" : String(t.id) === event.away.id ? "away" : null;
    return t.displayName === event.home.name ? "home" : t.displayName === event.away.name ? "away" : null;
  };
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : null);
  const pitch = new Map<string, PitchEvent>();
  const commentary = new Map<string, CommentaryItem>();
  const plays: Json[] = [...(raw?.commentary ?? []).filter((c: Json) => c?.play).map((c: Json) => ({ ...c.play, text: c.play.text ?? c.text })), ...(raw?.keyEvents ?? [])];
  for (const p of plays) {
    const type = String(p.type?.type ?? "").toLowerCase();
    const id = String(p.id ?? `${type}-${p.clock?.value}-${commentary.size}`);
    const side = sideOf(p.team);
    const names = (p.participants ?? []).map((x: Json) => x.athlete?.displayName).filter(Boolean) as string[];
    const minute = p.clock?.displayValue ?? "";
    // kto wszedł, a kto zszedł, oraz asysta – z opisu ESPN, bo kolejność zawodników w danych bywa różna
    const text = String(p.text ?? "");
    const sub = type === "substitution" ? text.match(/\.\s*(.+?) replaces (.+?)(?: because .*)?\.?$/) : null;
    const assist = type.startsWith("goal") ? text.match(/Assisted by (.+?)(?: with| following|\.)/) : null;
    const player = sub?.[1] ?? names[0] ?? null;
    const second = sub?.[2] ?? assist?.[1] ?? null;
    const label = playLabel(type);
    if (label && !commentary.has(id)) commentary.set(id, { id, minute, type, label, side, player: sub || type !== "substitution" ? player : names.join(", ") || null, second });
    const kind = pitchKind(type);
    const x = num(p.fieldPositionX), y = num(p.fieldPositionY);
    if (!kind || !side || x === null || y === null || (x === 0 && y === 0) || pitch.has(id)) continue;
    const x2 = num(p.fieldPosition2X), y2 = num(p.fieldPosition2Y);
    const has2 = x2 !== null && y2 !== null && !(x2 === 0 && y2 === 0);
    // y = 0 to prawa strona patrząc w kierunku ataku → u gospodarzy (atak w prawo) dół ekranu
    const at = (px: number, py: number) => (side === "home" ? { x: px, y: 100 - py } : { x: 100 - px, y: py });
    const a = at(x, y), b = has2 ? at(x2!, y2!) : null;
    pitch.set(id, { id, kind, side, minute, player: names[0] ?? null, x: a.x, y: a.y, x2: b?.x ?? null, y2: b?.y ?? null });
  }
  const key = (m: string) => { const r = m.match(/^(\d+)'?(?:\+(\d+))?/); return r ? Number(r[1]) + Number(r[2] ?? 0) / 100 : 0; };
  return {
    pitch: [...pitch.values()].sort((a, b) => key(a.minute) - key(b.minute)),
    commentary: [...commentary.values()].sort((a, b) => key(b.minute) - key(a.minute)),
  };
}

const teamLogoUrl = (id: string) => (/^\d+$/.test(id) ? `https://a.espncdn.com/i/teamlogos/soccer/500/${id}.png` : null);
const scoreNum = (v: unknown) => { const n = Number(typeof v === "object" && v ? (v as Json).value ?? (v as Json).displayValue : v); return v === undefined || v === null || v === "" || !Number.isFinite(n) ? null : n; };

/** Bezpośrednie mecze i ostatnie mecze obu drużyn (z ESPN). */
export function parseHistory(raw: Json): { h2h: PastGame[]; lastGames: MatchDetail["lastGames"] } {
  const h2h = new Map<string, PastGame>();
  for (const s of raw?.seasonseries ?? []) for (const e of s?.events ?? []) {
    const c: Json[] = e.competitors ?? e.competitions?.[0]?.competitors ?? [];
    const h = c.find((x) => x.homeAway === "home"), a = c.find((x) => x.homeAway === "away");
    if (!h || !a || !(e.statusType?.completed ?? e.status === "post")) continue;
    const t = (x: Json) => ({ id: String(x.team?.id ?? ""), name: x.team?.displayName ?? x.team?.shortDisplayName ?? "?", logo: x.team?.logo ?? x.team?.logos?.[0]?.href ?? teamLogoUrl(String(x.team?.id ?? "")), score: scoreNum(x.score) });
    const g: PastGame = { id: String(e.id), date: e.date ?? e.gameDate ?? "", competition: e.competitionName ?? "", home: t(h), away: t(a) };
    if (g.date && g.home.score !== null && g.away.score !== null) h2h.set(g.id, g);
  }
  const lastGames = (raw?.lastFiveGames ?? []).map((l: Json) => {
    const teamId = String(l.team?.id ?? "");
    const me = { id: teamId, name: l.team?.displayName ?? "?", logo: l.team?.logo ?? teamLogoUrl(teamId) };
    const games: PastGame[] = (l.events ?? []).flatMap((e: Json) => {
      const oppId = String(e.opponent?.id ?? "");
      const opp = { id: oppId, name: e.opponent?.displayName ?? e.opponent?.abbreviation ?? "?", logo: e.opponentLogo ?? e.opponent?.logo ?? teamLogoUrl(oppId) };
      const atHome = String(e.homeTeamId) === teamId;
      const hs = scoreNum(e.homeTeamScore), as = scoreNum(e.awayTeamScore);
      if (!e.gameDate || hs === null || as === null) return [];
      return [{ id: String(e.id), date: e.gameDate, competition: e.competitionName ?? e.leagueName ?? "", home: { ...(atHome ? me : opp), score: hs }, away: { ...(atHome ? opp : me), score: as } }];
    });
    return { teamId, games: games.sort((x, y) => y.date.localeCompare(x.date)) };
  });
  return { h2h: [...h2h.values()].sort((a, b) => b.date.localeCompare(a.date)), lastGames };
}

/* ---------------- Tabele i terminarze ---------------- */

const ZONE_PL: [RegExp, string][] = [
  [/round of 16/i, "Awans do 1/8 finału"],
  [/playoffs? - seeded/i, "Baraże (rozstawieni)"],
  [/playoffs? - unseeded/i, "Baraże (nierozstawieni)"],
  [/mls cup.*wild card/i, "Play-off: dzika karta"],
  [/mls cup/i, "Play-off MLS"],
  [/eliminated/i, "Odpada"],
  [/champions league.*(qual|play)/i, "Eliminacje Ligi Mistrzów"],
  [/europa league.*(qual|play)/i, "Eliminacje Ligi Europy"],
  [/conference.*(qual|play)/i, "Eliminacje Ligi Konferencji"],
  [/champions league/i, "Liga Mistrzów"],
  [/conference/i, "Liga Konferencji"],
  [/europa league/i, "Liga Europy"],
  [/relegation.*play|play.*relegation/i, "Baraże o utrzymanie"],
  [/relegat/i, "Spadek"],
  [/promotion.*play|play.*promotion/i, "Baraże o awans"],
  [/promot/i, "Awans"],
];

export function parseStandings(data: Json): StandingGroup[] {
  const groups: Json[] = data?.children?.length ? data.children : data?.standings ? [data] : [];
  return groups.map((g) => {
    const rows: StandingRow[] = (g.standings?.entries ?? []).map((e: Json, i: number) => {
      const st = (n: string) => Number((e.stats ?? []).find((s: Json) => s.name === n)?.value ?? 0) || 0;
      const id = String(e.team?.id ?? "");
      const desc = String(e.note?.description ?? "");
      const color = `#${String(e.note?.color ?? "").replace(/#/g, "")}`;
      return {
        rank: st("rank") || i + 1, teamId: id, name: e.team?.displayName ?? "?", short: e.team?.shortDisplayName ?? e.team?.displayName ?? "?",
        logo: e.team?.logos?.[0]?.href ?? teamLogoUrl(id),
        played: st("gamesPlayed"), won: st("wins"), drawn: st("ties"), lost: st("losses"),
        gf: st("pointsFor"), ga: st("pointsAgainst"), gd: st("pointDifferential"), points: st("points"),
        zone: desc ? { label: ZONE_PL.find(([re]) => re.test(desc))?.[1] ?? desc, color: /^#[0-9a-f]{6}$/i.test(color) ? color : "#8b96a3" } : null,
      };
    });
    return { name: String(g.name ?? "").replace("Eastern Conference", "Konferencja Wschodnia").replace("Western Conference", "Konferencja Zachodnia"), rows: rows.sort((a, b) => a.rank - b.rank) };
  }).filter((g) => g.rows.length);
}

export async function standings(league: string): Promise<StandingGroup[]> {
  return parseStandings(await getJson(`https://site.api.espn.com/apis/v2/sports/soccer/${league}/standings`, 300));
}

export type Leader = { id: string; name: string; teamId: string; team: string; logo: string | null; value: number; games: number; goals: number; assists: number };

/** Najlepsi strzelcy i asystenci. */
export function parseLeaders(data: Json): { goals: Leader[]; assists: Leader[]; season: string | null } {
  const list = (name: string): Leader[] => {
    const cat = (data?.stats ?? []).find((s: Json) => s?.name === name);
    return (cat?.leaders ?? []).slice(0, 50).flatMap((l: Json) => {
      const a = l.athlete ?? {}, t = a.team ?? {};
      if (!a.id || !Number.isFinite(Number(l.value))) return [];
      const st = (n: string) => Number((a.statistics ?? []).find((x: Json) => x?.name === n)?.value ?? 0) || 0;
      const id = String(t.id ?? "");
      return [{ id: String(a.id), name: a.displayName ?? "?", teamId: id, team: t.displayName ?? t.name ?? "", logo: t.logos?.[0]?.href ?? teamLogoUrl(id), value: Number(l.value), games: st("appearances"), goals: st("totalGoals"), assists: st("goalAssists") }];
    });
  };
  return { goals: list("goalsLeaders"), assists: list("assistsLeaders"), season: data?.season?.displayName ?? null };
}
export async function leaders(league: string) {
  return parseLeaders(await getJson(`${SITE}/${league}/statistics`, 3600));
}

export type TeamRef = { id: string; name: string; short: string; logo: string | null; color: string | null; league: string };
const teamsMemo = new Map<string, { at: number; teams: TeamRef[] }>();
export async function leagueTeams(league: string): Promise<TeamRef[]> {
  const memo = teamsMemo.get(league);
  if (memo && Date.now() - memo.at < 86400_000) return memo.teams;
  const data = await getJson(`${SITE}/${league}/teams`, 86400);
  const teams: TeamRef[] = (data?.sports?.[0]?.leagues?.[0]?.teams ?? []).flatMap((x: Json) => {
    const t = x?.team ?? {};
    return t.id ? [{ id: String(t.id), name: t.displayName ?? "?", short: t.shortDisplayName ?? t.displayName ?? "?", logo: t.logos?.[0]?.href ?? teamLogoUrl(String(t.id)), color: /^[0-9a-f]{6}$/i.test(t.color ?? "") ? t.color : null, league }] : [];
  });
  if (teams.length) teamsMemo.set(league, { at: Date.now(), teams });
  return teams;
}

/** Mecze drużyny w danej lidze: rozegrane i zaplanowane. */
export async function teamSchedule(league: string, teamId: string) {
  const [past, next] = await Promise.all([
    getJson(`${SITE}/${league}/teams/${teamId}/schedule`, 300),
    getJson(`${SITE}/${league}/teams/${teamId}/schedule?fixture=true`, 900).catch(() => null),
  ]);
  const norm = (d: Json) => (d?.events ?? []).map((e: Json) => normalizeEvent(e, league)) as MatchEvent[];
  const t = past?.team ?? next?.team ?? {};
  const now = Date.now();
  return {
    team: { id: String(t.id ?? teamId), name: t.displayName ?? "?", logo: t.logo ?? teamLogoUrl(teamId), color: /^[0-9a-f]{6}$/i.test(t.color ?? "") ? (t.color as string) : null, standing: t.standingSummary ?? null },
    results: norm(past).filter((e) => e.state === "post").sort((a, b) => b.date.localeCompare(a.date)),
    fixtures: norm(next).filter((e) => e.state === "pre" && Date.parse(e.date) > now - 3600_000).sort((a, b) => a.date.localeCompare(b.date)),
  };
}

/* ---------------- Kursy DraftKings na zakłady dodatkowe ---------------- */

export type PropItem = {
  type: string;
  athleteId: string | null;
  teamId: string | null;
  odds: number;
  target: number | null;
};

export async function propBets(league: string, id: string, fresh = false): Promise<PropItem[]> {
  const items: PropItem[] = [];
  let page = 1, pages = 1;
  do {
    const url = `${CORE}/${league}/events/${id}/competitions/${id}/odds/100/propBets?lang=en&region=us&limit=1000&page=${page}`;
    let data: Json;
    try {
      data = await getJson(url, fresh ? 0 : 120);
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
