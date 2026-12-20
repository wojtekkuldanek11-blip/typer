import "server-only";
import { supabaseAdmin } from "./supabase/admin";
import type { MainOdds, MatchEvent } from "./types";
import { teamSimilarity } from "./util";

/* eslint-disable @typescript-eslint/no-explicit-any */
type OddsApiEvent = {
  id: string;
  commence_time: string;
  home_team: string;
  away_team: string;
  bookmakers: {
    key: string;
    title: string;
    last_update: string;
    markets: { key: string; outcomes: { name: string; price: number; point?: number }[] }[];
  }[];
};

type Cached = { events: OddsApiEvent[]; remaining: number | null; used: number | null };

const BASE = "https://api.the-odds-api.com/v4/sports";
/** Kolejność bukmacherów: bierzemy pierwszego, który ma kurs na mecz. */
const PREFERRED = ["pinnacle", "unibet_eu", "betsson", "nordicbet", "williamhill", "marathonbet", "betclic", "sport888", "tipico_de", "betway", "coolbet", "onexbet"];

export function oddsApiEnabled(): boolean {
  return !!process.env.ODDS_API_KEY;
}

function ttlMinutes(): number {
  const v = Number(process.env.ODDS_API_CACHE_MINUTES);
  return Number.isFinite(v) && v >= 5 ? v : 360;
}

const memo = new Map<string, { at: number; data: Cached }>();
const inflight = new Map<string, Promise<Cached | null>>();

/** Kursy z The Odds API dla jednej ligi – z cache w bazie (oszczędza kredyty). */
export async function oddsApiLeague(sportKey: string): Promise<{ data: Cached; fetchedAt: string } | null> {
  if (!oddsApiEnabled()) return null;
  const ttl = ttlMinutes() * 60_000;
  const m = memo.get(sportKey);
  if (m && Date.now() - m.at < ttl) return { data: m.data, fetchedAt: new Date(m.at).toISOString() };

  const db = supabaseAdmin();
  const key = `oddsapi:${sportKey}`;
  const { data: row } = await db.from("odds_cache").select("data, fetched_at").eq("key", key).maybeSingle<{ data: Cached; fetched_at: string }>();
  if (row && Date.now() - Date.parse(row.fetched_at) < ttl) {
    memo.set(sportKey, { at: Date.parse(row.fetched_at), data: row.data });
    return { data: row.data, fetchedAt: row.fetched_at };
  }

  if (!inflight.has(sportKey)) {
    inflight.set(sportKey, (async () => {
      const url = `${BASE}/${sportKey}/odds?regions=eu&markets=h2h,totals&oddsFormat=decimal&apiKey=${process.env.ODDS_API_KEY}`;
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(`The Odds API: HTTP ${res.status} ${text.slice(0, 120)}`);
      }
      const events = (await res.json()) as OddsApiEvent[];
      const data: Cached = {
        events,
        remaining: Number(res.headers.get("x-requests-remaining")) || null,
        used: Number(res.headers.get("x-requests-used")) || null,
      };
      const fetchedAt = new Date().toISOString();
      await db.from("odds_cache").upsert({ key, data, fetched_at: fetchedAt } as any);
      await db.from("odds_cache").upsert({ key: "oddsapi:_meta", data: { remaining: data.remaining, used: data.used, at: fetchedAt }, fetched_at: fetchedAt } as any);
      memo.set(sportKey, { at: Date.now(), data });
      return data;
    })().finally(() => setTimeout(() => inflight.delete(sportKey), 1000)));
  }
  try {
    const data = await inflight.get(sportKey)!;
    return data ? { data, fetchedAt: new Date().toISOString() } : null;
  } catch (err) {
    // przy błędzie użyj starszych danych z cache, jeśli są (lepsze niż nic, ale tylko do 24 h)
    if (row && Date.now() - Date.parse(row.fetched_at) < 24 * 3600_000) return { data: row.data, fetchedAt: row.fetched_at };
    throw err;
  }
}

export async function oddsApiMeta(): Promise<{ remaining: number | null; used: number | null; at: string } | null> {
  if (!oddsApiEnabled()) return null;
  const { data } = await supabaseAdmin().from("odds_cache").select("data").eq("key", "oddsapi:_meta").maybeSingle<{ data: any }>();
  return data?.data ?? null;
}

/** Dopasowanie meczu ESPN do meczu z The Odds API (czas ±3 h + podobieństwo nazw). */
export function matchOddsApiEvent(e: MatchEvent, list: OddsApiEvent[]): OddsApiEvent | null {
  let best: { ev: OddsApiEvent; score: number } | null = null;
  const t = Date.parse(e.date);
  for (const ev of list) {
    const dt = Math.abs(Date.parse(ev.commence_time) - t);
    if (dt > 3 * 3600_000) continue;
    const h = teamSimilarity(e.home.name, ev.home_team);
    const a = teamSimilarity(e.away.name, ev.away_team);
    const ok = (h >= 0.5 && a >= 0.5) || (dt <= 20 * 60_000 && (h >= 0.5 || a >= 0.5));
    if (!ok) continue;
    const score = h + a - dt / 3600_000 / 10;
    if (!best || score > best.score) best = { ev, score };
  }
  return best?.ev ?? null;
}

export function oddsFromOddsApi(e: MatchEvent, ev: OddsApiEvent): MainOdds | null {
  const books = [...ev.bookmakers].sort((x, y) => {
    const ix = PREFERRED.indexOf(x.key), iy = PREFERRED.indexOf(y.key);
    return (ix < 0 ? 99 : ix) - (iy < 0 ? 99 : iy);
  });
  const book = books.find((b) => b.markets.some((m) => m.key === "h2h" && m.outcomes.length === 3));
  if (!book) return null;
  const h2h = book.markets.find((m) => m.key === "h2h")!;
  const draw = h2h.outcomes.find((o) => /^draw$/i.test(o.name))?.price ?? null;
  const rest = h2h.outcomes.filter((o) => !/^draw$/i.test(o.name));
  const homeO = rest.find((o) => o.name === ev.home_team) ?? rest.sort((x, y) => teamSimilarity(y.name, e.home.name) - teamSimilarity(x.name, e.home.name))[0];
  const awayO = rest.find((o) => o !== homeO);
  const totals = book.markets.find((m) => m.key === "totals");
  let total: MainOdds["total"] = null;
  if (totals) {
    const over = totals.outcomes.find((o) => /^over$/i.test(o.name));
    const under = totals.outcomes.find((o) => /^under$/i.test(o.name) && o.point === over?.point);
    if (over?.point !== undefined && under) total = { line: over.point, over: over.price, under: under.price };
  }
  return { source: `${book.title} (The Odds API)`, home: homeO?.price ?? null, draw, away: awayO?.price ?? null, total };
}
