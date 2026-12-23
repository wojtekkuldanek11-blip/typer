import "server-only";
import { z } from "zod";
import { findOutcome } from "./markets";
import { LIVE_DELAY_MS, liveBlock, liveState } from "./live-bets";
import { systemOdds } from "./play-logic";
import { matchBundle } from "./service";
import type { UserSettings } from "./settings";
import { supabaseAdmin } from "./supabase/admin";
import type { Selection } from "./types";
import { isLeague } from "./leagues";
import { selectionSlots } from "./slots";
import { applyFactor, quoteGroup, type Leg } from "./sgp";
import type { Market } from "./types";

export const PlaceBetSchema = z.object({
  stake: z.number().positive().max(10_000_000),
  acceptChanges: z.boolean().optional(),
  /** kurs łączny, który widział użytkownik (do wykrycia zmiany) */
  quotedTotal: z.number().optional(),
  /** kupon systemowy: ile typów musi wejść */
  system: z.number().int().min(2).max(10).optional(),
  note: z.string().trim().max(280).optional(),
  selections: z
    .array(
      z.object({
        event_id: z.string().regex(/^\d+$/),
        league: z.string().refine(isLeague, "Nieznana liga"),
        market_key: z.string().min(1).max(60),
        pick: z.string().min(1).max(40),
        odds: z.number().gt(1),
      }),
    )
    .min(1)
    .max(20),
});

export type PlaceBetResult =
  | { ok: true; betId: string }
  | { ok: false; status: number; error: string; changed?: { event_id: string; market_key: string; pick: string; odds: number | null }[] };

const round2 = (x: number) => Math.round(x * 100) / 100;

export type PriceResult =
  | { ok: true; rows: (Selection & { book_odds: number })[]; total: number; plain: number; groups: { event_id: string; factor: number; note: string | null }[]; changed: Changed[]; /** trwające mecze: stan w chwili wyceny */ live: Map<string, string> }
  | { ok: false; status: number; error: string; changed?: Changed[] };
type Changed = { event_id: string; market_key: string; pick: string; odds: number | null };
type SlipInput = Pick<z.infer<typeof PlaceBetSchema>, "selections" | "acceptChanges">;

/** Sprawdza typy na świeżych danych i wylicza kurs (z korelacją dla typów z jednego meczu). */
export async function priceSlip(input: SlipInput, settings: UserSettings, fresh = false): Promise<PriceResult> {
  const slots = input.selections.flatMap((s) => selectionSlots(s.event_id, s.market_key, s.pick));
  if (new Set(slots).size !== slots.length) return { ok: false, status: 400, error: "Na kuponie są typy, których nie można łączyć (wykluczają się albo jeden przesądza drugi)." };

  const now = Date.now();
  const changed: Changed[] = [];
  const rows: (Selection & { book_odds: number })[] = [];
  const marketsByEvent = new Map<string, Market[]>();
  const live = new Map<string, string>();

  // Kursy sprawdzamy na świeżych danych – nie ufamy temu, co przysłała przeglądarka.
  const uniq = [...new Map(input.selections.map((s) => [s.event_id, s])).values()];
  const fetched = await Promise.all(uniq.map((s) => matchBundle(s.league, s.event_id, settings, undefined, fresh)));
  const byEvent = new Map(uniq.map((s, i) => [s.event_id, fetched[i]]));
  for (const s of input.selections) {
    const b = byEvent.get(s.event_id);
    if (!b) return { ok: false, status: 404, error: `Nie znaleziono meczu ${s.event_id}.` };
    const e = b.event;
    marketsByEvent.set(e.id, b.markets);
    const name = `${e.home.name} – ${e.away.name}`;
    if (e.state === "in") {
      const why = liveBlock(e);
      if (why) return { ok: false, status: 409, error: `${name}: ${why.charAt(0).toLowerCase()}${why.slice(1)}.${/zamknięte/.test(why) ? "" : " Spróbuj za chwilę."}` };
      // model kreatora liczy mecz od 0:0, więc w trakcie gry nie łączymy typów z jednego spotkania
      if (input.selections.filter((x) => x.event_id === e.id).length > 1) return { ok: false, status: 400, error: `${name}: na żywo można wziąć jeden typ z meczu.` };
      live.set(e.id, liveState(e));
    } else if (e.state !== "pre" || Date.parse(e.date) <= now) {
      return { ok: false, status: 409, error: e.state === "pre" ? `${name}: mecz właśnie się zaczyna. Zakłady na żywo otworzą się za chwilę.` : `${name}: mecz się skończył, typ jest zamknięty.` };
    }
    const hit = findOutcome(b.markets, s.market_key, s.pick);
    if (!hit) {
      changed.push({ event_id: s.event_id, market_key: s.market_key, pick: s.pick, odds: null });
      continue;
    }
    const current = round2(hit.outcome.odds);
    if (Math.abs(current - s.odds) > 0.001) {
      changed.push({ event_id: s.event_id, market_key: s.market_key, pick: s.pick, odds: current });
      if (!input.acceptChanges) continue;
    }
    rows.push({
      event_id: e.id, league: e.league, league_name: e.leagueName, home: e.home.name, away: e.away.name,
      home_logo: e.home.logo, away_logo: e.away.logo, kickoff: e.date,
      market: hit.market.code, market_key: hit.market.key, market_label: hit.market.label,
      pick: hit.outcome.pick, pick_label: live.has(e.id) ? `${hit.outcome.label} (przy ${e.home.score}:${e.away.score}, ${/HALFTIME/.test(e.statusName) ? "przerwa" : e.clock})` : hit.outcome.label, line: hit.outcome.line ?? null,
      player_id: hit.outcome.playerId ?? null, player_name: hit.outcome.playerName ?? null, stat: hit.outcome.stat ?? null,
      odds: current, book_odds: current, source: hit.market.source,
    });
  }
  if (changed.some((c) => c.odds === null)) {
    return { ok: false, status: 409, error: "Część typów nie jest już dostępna u bukmachera. Usuń je z kuponu.", changed };
  }
  if (changed.length && !input.acceptChanges) {
    return { ok: false, status: 409, error: "Kursy się zmieniły. Sprawdź nowe kursy i potwierdź ponownie.", changed };
  }

  // Kreator zakładów: typy z jednego meczu wyceniane z korelacją
  const groups: { event_id: string; factor: number; note: string | null }[] = [];
  for (const [eventId, markets] of marketsByEvent) {
    const idx = rows.map((r, i) => (r.event_id === eventId ? i : -1)).filter((i) => i >= 0);
    if (idx.length < 2) continue;
    const legs: Leg[] = idx.map((i) => ({ market: rows[i].market, marketKey: rows[i].market_key, pick: rows[i].pick, line: rows[i].line, playerId: rows[i].player_id, odds: rows[i].book_odds }));
    const q = quoteGroup(legs, markets);
    if (q.impossible) {
      const r = rows[idx[0]];
      return { ok: false, status: 400, error: `${r.home} – ${r.away}: te typy nie mogą wejść razem.` };
    }
    const eff = applyFactor(legs, q);
    // dodatkowa marża bukmachera w kreatorze: (1 − m) za każdy typ ponad pierwszy
    const margin = Math.pow(1 - settings.sgpMargin, (idx.length - 1) / idx.length);
    idx.forEach((ri, k) => (rows[ri].odds = Math.max(1.001, Math.round(eff[k] * margin * 1000) / 1000)));
    groups.push({ event_id: eventId, factor: q.factor, note: q.note });
  }
  const plain = round2(rows.reduce((a, r) => a * r.book_odds, 1));
  const total = round2(rows.reduce((a, r) => a * r.odds, 1));
  return { ok: true, rows, total, plain, groups, changed, live };
}

export async function placeBet(userId: string, input: z.infer<typeof PlaceBetSchema>, settings: UserSettings): Promise<PlaceBetResult> {
  let priced = await priceSlip(input, settings, true);
  if (!priced.ok) return priced;
  if (priced.live.size) {
    // Mecz trwa: jak u bukmachera odczekaj chwilę i sprawdź wszystko od nowa. Liczy się kurs, który widział gracz.
    if (priced.changed.length) return { ok: false, status: 409, error: "Kursy się zmieniły. Sprawdź nowe kursy i potwierdź ponownie.", changed: priced.changed };
    const before = priced.live;
    await new Promise((r) => setTimeout(r, LIVE_DELAY_MS));
    const again = await priceSlip({ selections: input.selections, acceptChanges: false }, settings, true);
    if (!again.ok) return again;
    for (const [id, state] of again.live) {
      if (before.get(id) !== state) return { ok: false, status: 409, error: "W meczu właśnie coś się wydarzyło. Sprawdź wynik i kursy, potem spróbuj ponownie." };
    }
    priced = again;
  }
  const system = input.system && input.system < priced.rows.length ? input.system : undefined;
  if (system && (priced.rows.length > 10 || priced.groups.length)) return { ok: false, status: 400, error: priced.groups.length ? "W systemie każdy typ musi być z innego meczu." : "System może mieć najwyżej 10 typów." };
  const total = system ? round2(systemOdds(priced.rows.map((r) => r.odds), system)) : priced.total;
  if (input.quotedTotal !== undefined && Math.abs(total - input.quotedTotal) > 0.011 && !input.acceptChanges) {
    return { ok: false, status: 409, error: `Kurs łączny zmienił się na ${total.toFixed(2)}. Potwierdź ponownie.`, changed: [] };
  }
  const { data, error } = await supabaseAdmin().rpc("place_bet" as never, {
    p_user: userId,
    p_stake: round2(input.stake),
    p_selections: priced.rows,
    p_stake_tax: settings.stakeTax,
    p_win_tax_rate: settings.winTaxRate,
    p_win_tax_threshold: settings.winTaxThreshold,
    ...(system ? { p_system: system } : {}),
    ...(input.note ? { p_note: input.note } : {}),
  } as never);
  if (error) return { ok: false, status: 400, error: /place_bet/.test(error.message) ? "Baza nie ma jeszcze nowych funkcji. Uruchom plik baza.sql w Supabase." : error.message };
  return { ok: true, betId: String(data) };
}
