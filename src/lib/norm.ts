import type { BetRow } from "./db-types";

/** Liczby z bazy przychodzą jako tekst – zamiana na number i sortowanie typów. */
export function normBet(b: BetRow): BetRow {
  return {
    ...b,
    stake: Number(b.stake),
    total_odds: Number(b.total_odds),
    potential_return: Number(b.potential_return),
    payout: Number(b.payout),
    stake_net: b.stake_net === null || b.stake_net === undefined ? null : Number(b.stake_net),
    win_tax: Number(b.win_tax ?? 0),
    win_tax_rate: Number(b.win_tax_rate ?? 0),
    bet_selections: [...(b.bet_selections ?? [])]
      .map((s) => ({ ...s, odds: Number(s.odds), book_odds: s.book_odds === null || s.book_odds === undefined ? null : Number(s.book_odds), line: s.line === null ? null : Number(s.line) }))
      .sort((x, y) => x.kickoff.localeCompare(y.kickoff)),
  };
}
