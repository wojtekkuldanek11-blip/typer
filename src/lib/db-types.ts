export type BetStatus = "pending" | "won" | "lost" | "void" | "cancelled" | "cashed";

export type SelectionRow = {
  id: string;
  bet_id: string;
  event_id: string;
  league: string;
  league_name: string;
  home: string;
  away: string;
  home_logo: string | null;
  away_logo: string | null;
  kickoff: string;
  market: string;
  market_key: string;
  market_label: string;
  pick: string;
  pick_label: string;
  line: number | null;
  player_name: string | null;
  odds: number;
  book_odds: number | null;
  source: string;
  status: "pending" | "won" | "lost" | "void";
  result_note: string | null;
};

export type BetRow = {
  id: string;
  user_id?: string;
  kind: "single" | "acca" | "system";
  /** kupon systemowy: ile typów musi wejść */
  system_k?: number | null;
  note?: string | null;
  shared_id?: string | null;
  stake: number;
  total_odds: number;
  potential_return: number;
  status: BetStatus;
  payout: number;
  stake_net: number | null;
  win_tax: number;
  win_tax_rate: number;
  placed_at: string;
  settled_at: string | null;
  bet_selections: SelectionRow[];
};

export type TxRow = {
  id: string;
  type: "deposit" | "withdraw" | "stake" | "payout" | "refund" | "reset" | "challenge" | "challenge_win" | "cashout" | "duel" | "duel_win";
  amount: number;
  balance_after: number;
  bet_id: string | null;
  note: string | null;
  created_at: string;
};
