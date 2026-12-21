"use client";
import { useCallback, useEffect, useState } from "react";
import { supabaseBrowser } from "./supabase/client";
import type { BetRow, TxRow } from "./db-types";
import { normBet } from "./norm";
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
