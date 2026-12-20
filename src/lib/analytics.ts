import type { BetRow, TxRow } from "./db-types";

export const isSettled = (b: BetRow) => b.status !== "pending";
export const profitOf = (b: BetRow) => (b.status === "pending" ? 0 : b.payout - b.stake);

export function summarize(bets: BetRow[]) {
  const settled = bets.filter((b) => b.status === "won" || b.status === "lost" || b.status === "void");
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
    if (b.status === "pending" || !b.settled_at) continue;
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
