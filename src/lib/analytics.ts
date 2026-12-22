import type { BetRow, TxRow } from "./db-types";

export const isSettled = (b: BetRow) => b.status !== "pending";
export const profitOf = (b: BetRow) => (b.status === "pending" ? 0 : b.payout - b.stake);

export function summarize(bets: BetRow[]) {
  const settled = bets.filter((b) => b.status === "won" || b.status === "lost" || b.status === "void" || b.status === "cashed");
  const won = bets.filter((b) => b.status === "won");
  const lost = bets.filter((b) => b.status === "lost");
  const pending = bets.filter((b) => b.status === "pending");
  const staked = settled.reduce((a, b) => a + b.stake, 0);
  const returned = settled.reduce((a, b) => a + b.payout, 0);
  const decided = won.length + lost.length;
  return {
    total: bets.length,
    won: won.length,
    lost: lost.length,
    void: bets.filter((b) => b.status === "void").length,
    cashed: bets.filter((b) => b.status === "cashed").length,
    cancelled: bets.filter((b) => b.status === "cancelled").length,
    pending: pending.length,
    inPlay: pending.reduce((a, b) => a + b.stake, 0),
    staked,
    returned,
    profit: returned - staked,
    winRate: decided ? won.length / decided : 0,
    roi: staked ? (returned - staked) / staked : 0,
    avgOdds: settled.length ? settled.reduce((a, b) => a + b.total_odds, 0) / settled.length : 0,
  };
}

/** Saldo w czasie z historii transakcji (balance_after). */
export function balanceSeries(tx: TxRow[]) {
  return [...tx]
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((t) => ({ t: Date.parse(t.created_at), saldo: Number(t.balance_after) }));
}

export function dayKey(iso: string) {
  return new Date(iso).toLocaleDateString("sv-SE");
}

/** Zysk/strata per dzień rozliczenia. */
export function profitByDay(bets: BetRow[], days: number | null) {
  const from = days ? Date.now() - days * 86400_000 : 0;
  const map = new Map<string, number>();
  for (const b of bets) {
    if (b.status === "pending" || b.status === "cancelled" || !b.settled_at) continue;
    if (Date.parse(b.settled_at) < from) continue;
    const k = dayKey(b.settled_at);
    map.set(k, (map.get(k) ?? 0) + profitOf(b));
  }
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([day, zysk]) => ({ day, zysk: Math.round(zysk * 100) / 100 }));
}

export function groupProfit(bets: BetRow[], keyOf: (b: BetRow) => string[]) {
  const map = new Map<string, { key: string; count: number; won: number; lost: number; profit: number }>();
  for (const b of bets) {
    if (b.status === "pending" || b.status === "cancelled") continue;
    for (const k of new Set(keyOf(b))) {
      const r = map.get(k) ?? { key: k, count: 0, won: 0, lost: 0, profit: 0 };
      r.count++;
      if (b.status === "won") r.won++;
      if (b.status === "lost") r.lost++;
      r.profit += profitOf(b);
      map.set(k, r);
    }
  }
  return [...map.values()].sort((a, b) => b.profit - a.profit);
}

/** Skuteczność pojedynczych typów (także z kuponów AKO) wg rodzaju zakładu. */
export function selectionAccuracy(bets: BetRow[]) {
  const map = new Map<string, { key: string; won: number; lost: number }>();
  for (const b of bets) for (const s of b.bet_selections) {
    if (s.status !== "won" && s.status !== "lost") continue;
    const r = map.get(s.market_label) ?? { key: s.market_label, won: 0, lost: 0 };
    r[s.status]++;
    map.set(s.market_label, r);
  }
  return [...map.values()].map((r) => ({ ...r, rate: r.won / (r.won + r.lost) })).sort((a, b) => b.won + b.lost - (a.won + a.lost));
}

/* ---------------- Podziały, passa, kalendarz ---------------- */

/** Rodzaje zakładów w grupach zrozumiałych dla człowieka. */
export const MARKET_GROUP: Record<string, string> = {
  "1X2": "Wynik meczu", DC: "Podwójna szansa", DNB: "Bez remisu", HANDICAP: "Handicap", CS: "Dokładny wynik",
  OU: "Liczba goli", BTTS: "Obie strzelą", BTTS_OR_O25: "Obie strzelą", TEAM_OU: "Gole drużyny", FIRST_TEAM: "Pierwszy gol",
  HT_1X2: "Połowy", SH_1X2: "Połowy", HT_OU: "Połowy", HT_TEAM_OU: "Połowy",
  ANY_GOAL: "Strzelcy", FIRST_GOAL: "Strzelcy", LAST_GOAL: "Strzelcy", GOAL_2PLUS: "Strzelcy", GOAL_3PLUS: "Strzelcy",
  PLAYER_STAT: "Statystyki zawodnika", CARD: "Kartki", RED_CARD: "Kartki", CORNERS_OU: "Rzuty rożne",
};

export type SplitRow = { key: string; count: number; won: number; lost: number; staked: number; profit: number };

/**
 * Zysk z podziałem na typy. Na kuponie z kilkoma typami stawka i zysk dzielą się po równo między typy,
 * więc suma wszystkich wierszy zgadza się z łącznym zyskiem.
 */
export function splitProfit(bets: BetRow[], keyOf: (s: BetRow["bet_selections"][number]) => string): SplitRow[] {
  const map = new Map<string, SplitRow>();
  for (const b of bets) {
    if (b.status === "pending" || b.status === "cancelled" || !b.bet_selections.length) continue;
    const n = b.bet_selections.length;
    for (const s of b.bet_selections) {
      const k = keyOf(s);
      const r = map.get(k) ?? { key: k, count: 0, won: 0, lost: 0, staked: 0, profit: 0 };
      r.count++;
      if (s.status === "won") r.won++;
      if (s.status === "lost") r.lost++;
      r.staked += b.stake / n;
      r.profit += profitOf(b) / n;
      map.set(k, r);
    }
  }
  return [...map.values()].sort((a, b) => b.profit - a.profit);
}

export const ODDS_RANGES: [number, number, string][] = [[0, 1.5, "do 1,50"], [1.5, 2, "1,50–2,00"], [2, 3, "2,00–3,00"], [3, 5, "3,00–5,00"], [5, 10, "5,00–10,00"], [10, Infinity, "10,00 i więcej"]];

/** Zysk według łącznego kursu kuponu, w kolejności od najniższych kursów. */
export function profitByOdds(bets: BetRow[]): SplitRow[] {
  return ODDS_RANGES.map(([lo, hi, key]) => {
    const l = bets.filter((b) => b.status !== "pending" && b.status !== "cancelled" && b.total_odds >= lo && b.total_odds < hi);
    return { key, count: l.length, won: l.filter((b) => b.status === "won").length, lost: l.filter((b) => b.status === "lost").length, staked: l.reduce((a, b) => a + b.stake, 0), profit: l.reduce((a, b) => a + profitOf(b), 0) };
  }).filter((r) => r.count);
}

export type Streaks = { current: number; kind: "won" | "lost" | null; bestWon: number; worstLost: number };

/** Passa: kolejne wygrane albo przegrane kupony (zwroty i wykupy jej nie przerywają). */
export function streaks(bets: BetRow[]): Streaks {
  const seq = bets.filter((b) => (b.status === "won" || b.status === "lost") && b.settled_at).sort((a, b) => a.settled_at!.localeCompare(b.settled_at!)).map((b) => b.status as "won" | "lost");
  let run = 0, kind: "won" | "lost" | null = null, bestWon = 0, worstLost = 0;
  for (const s of seq) {
    run = s === kind ? run + 1 : 1;
    kind = s;
    if (s === "won") bestWon = Math.max(bestWon, run); else worstLost = Math.max(worstLost, run);
  }
  return { current: run, kind, bestWon, worstLost };
}

/** Dni ostatnich tygodni (od poniedziałku) z zyskiem; null = nic się tego dnia nie rozliczyło. */
export function profitCalendar(bets: BetRow[], weeks: number, now = new Date()) {
  const by = new Map<string, { profit: number; count: number }>();
  for (const b of bets) {
    if (b.status === "pending" || b.status === "cancelled" || !b.settled_at) continue;
    const k = dayKey(b.settled_at);
    const r = by.get(k) ?? { profit: 0, count: 0 };
    r.profit += profitOf(b);
    r.count++;
    by.set(k, r);
  }
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - (weeks - 1) * 7);
  const today = dayKey(now.toISOString());
  const out: { day: string; profit: number | null; count: number; future: boolean }[][] = [];
  for (let w = 0; w < weeks; w++) {
    const col = [];
    for (let i = 0; i < 7; i++) {
      const k = dayKey(d.toISOString());
      const r = by.get(k);
      col.push({ day: k, profit: r ? Math.round(r.profit * 100) / 100 : null, count: r?.count ?? 0, future: k > today });
      d.setDate(d.getDate() + 1);
    }
    out.push(col);
  }
  return out;
}
