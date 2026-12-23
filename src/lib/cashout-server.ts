import "server-only";
import { findEvent } from "./espn";
import { cashAmount, liveValue, type CashLeg } from "./cashout";
import { priceSlip } from "./bets";
import { supabaseAdmin } from "./supabase/admin";
import type { UserSettings } from "./settings";
import type { MatchEvent } from "./types";

/* eslint-disable @typescript-eslint/no-explicit-any */

export type CashQuote = { betId: string; available: boolean; amount: number; tax: number; pending: number; reason: string | null };

type Sel = CashLeg & { event_id: string; league: string; kickoff: string; status: string; book_odds: number };

/** Wycena wykupu jednego kuponu na świeżych danych. */
async function quoteBet(bet: any, settings: UserSettings, events: Map<string, Promise<MatchEvent | null>>): Promise<CashQuote> {
  const sels: Sel[] = (bet.bet_selections ?? []).map((s: any) => ({ ...s, odds: Number(s.odds), book_odds: Number(s.book_odds ?? s.odds), line: s.line === null ? null : Number(s.line) }));
  const pending = sels.filter((s) => s.status === "pending");
  const no = (reason: string): CashQuote => ({ betId: bet.id, available: false, amount: 0, tax: 0, pending: pending.length, reason });
  if (bet.status !== "pending" || !pending.length) return no("Kupon jest już rozliczony.");
  if (bet.kind === "system") return no("Kuponu systemowego nie da się wykupić.");
  if (sels.some((s) => s.status === "lost")) return no("Kupon jest już przegrany.");

  let value = sels.filter((s) => s.status === "won").reduce((a, s) => a * s.odds, 1);
  const byEvent = new Map<string, Sel[]>();
  for (const s of pending) byEvent.set(s.event_id, [...(byEvent.get(s.event_id) ?? []), s]);
  for (const [id, legs] of byEvent) {
    if (!events.has(id)) events.set(id, findEvent(legs[0].league, id, legs[0].kickoff, true).catch(() => null));
    const e = await events.get(id)!;
    if (!e) return no("Nie udało się pobrać danych meczu.");
    if (e.state === "post") return no("Mecz się skończył, kupon zaraz się rozliczy.");
    if (e.state === "void") return no("Mecz przełożony lub odwołany.");
    if (e.state === "in") {
      const v = liveValue(e, legs);
      if (!v.ok) return no(v.reason);
      value *= v.value;
      continue;
    }
    if (Date.parse(e.date) <= Date.now()) return no("Mecz właśnie się zaczyna.");
    // przed meczem: ile dziś kosztowałby ten sam zestaw typów
    const p = await priceSlip({ selections: legs.map((l) => ({ event_id: id, league: l.league, market_key: l.market_key, pick: l.pick, odds: Math.max(1.01, l.book_odds) })), acceptChanges: true }, settings, true);
    if (!p.ok) return no("Kurs na jeden z typów jest teraz niedostępny.");
    value *= legs.reduce((a, l) => a * l.odds, 1) / p.rows.reduce((a, r) => a * r.odds, 1);
  }
  const { amount, tax } = cashAmount(Number(bet.stake_net ?? bet.stake), value, {
    potential_return: Number(bet.potential_return), win_tax_rate: Number(bet.win_tax_rate), win_tax_threshold: Number(bet.win_tax_threshold),
  });
  if (amount < 0.1) return no("Wartość kuponu jest zbyt niska na wykup.");
  return { betId: bet.id, available: true, amount, tax, pending: pending.length, reason: null };
}

/** Wyceny wszystkich kuponów użytkownika, na których mecz już trwa. */
export async function cashOutQuotes(userId: string, settings: UserSettings, betId?: string): Promise<CashQuote[]> {
  let q = (supabaseAdmin() as any).from("bets").select("*, bet_selections(*)").eq("user_id", userId).eq("status", "pending");
  if (betId) q = q.eq("id", betId);
  const { data, error } = await q.order("placed_at", { ascending: false }).limit(30);
  if (error) throw new Error(error.message);
  const started = (data ?? []).filter((b: any) => b.bet_selections.some((s: any) => s.status !== "pending" || Date.parse(s.kickoff) <= Date.now()));
  const events = new Map<string, Promise<MatchEvent | null>>();
  return Promise.all(started.map((b: any) => quoteBet(b, settings, events)));
}

export async function cashOut(userId: string, betId: string, seen: number, settings: UserSettings): Promise<{ ok: true; amount: number } | { ok: false; status: number; error: string; amount?: number }> {
  const [q] = await cashOutQuotes(userId, settings, betId);
  if (!q) return { ok: false, status: 400, error: "Wykup jest możliwy dopiero po rozpoczęciu meczu. Wcześniej możesz anulować kupon." };
  if (!q.available) return { ok: false, status: 409, error: q.reason ?? "Wykup niedostępny." };
  if (q.amount < seen - Math.max(0.01, seen * 0.01)) return { ok: false, status: 409, error: "Kwota wykupu spadła. Sprawdź nową i potwierdź ponownie.", amount: q.amount };
  const { error } = await supabaseAdmin().rpc("cash_out_bet" as never, { p_user: userId, p_bet: betId, p_amount: q.amount, p_tax: q.tax, p_pending: q.pending } as never);
  if (error) return { ok: false, status: 400, error: /cash_out_bet/.test(error.message) ? "Wykup nie jest jeszcze włączony w bazie. Uruchom plik nowosci.sql w Supabase." : error.message };
  return { ok: true, amount: q.amount };
}
