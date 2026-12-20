"use client";
import { useCallback, useEffect, useState } from "react";
import { supabaseBrowser } from "./supabase/client";
import type { BetRow, TxRow } from "./db-types";
import { useApp } from "@/components/providers";

export function useBets(limit = 2000) {
  const { dataVersion } = useApp();
  const [bets, setBets] = useState<BetRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    const { data, error } = await supabaseBrowser()
      .from("bets")
      .select("*, bet_selections(*)")
      .order("placed_at", { ascending: false })
      .limit(limit);
    if (error) setError(error.message);
    else setBets((data ?? []).map(normBet));
  }, [limit]);
  useEffect(() => { load(); }, [load, dataVersion]);
  return { bets, error, reload: load };
}

export function useTx(limit = 5000) {
  const { dataVersion } = useApp();
  const [tx, setTx] = useState<TxRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    const { data, error } = await supabaseBrowser()
      .from("transactions")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) setError(error.message);
    else setTx((data ?? []).map((t: TxRow) => ({ ...t, amount: Number(t.amount), balance_after: Number(t.balance_after) })));
  }, [limit]);
  useEffect(() => { load(); }, [load, dataVersion]);
  return { tx, error, reload: load };
}

function normBet(b: BetRow): BetRow {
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
