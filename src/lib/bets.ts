import "server-only";
import { z } from "zod";
import { findOutcome } from "./markets";
import { matchBundle } from "./service";
import type { UserSettings } from "./settings";
import { supabaseAdmin } from "./supabase/admin";
import type { Selection } from "./types";
import { isLeague } from "./leagues";
import { selectionSlot } from "./slots";

export const PlaceBetSchema = z.object({
  stake: z.number().positive().max(10_000_000),
  acceptChanges: z.boolean().optional(),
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

export async function placeBet(userId: string, input: z.infer<typeof PlaceBetSchema>, settings: UserSettings): Promise<PlaceBetResult> {
  const slots = input.selections.map((s) => selectionSlot(s.event_id, s.market_key, s.pick));
  if (new Set(slots).size !== slots.length) return { ok: false, status: 400, error: "Na kuponie są typy, które się wykluczają (np. dwa wyniki tego samego meczu)." };

  const now = Date.now();
  const changed: NonNullable<Extract<PlaceBetResult, { ok: false }>["changed"]> = [];
  const rows: Selection[] = [];

  // Kursy sprawdzamy na świeżych danych – nie ufamy temu, co przysłała przeglądarka.
  const uniq = [...new Map(input.selections.map((s) => [s.event_id, s])).values()];
  const fetched = await Promise.all(uniq.map((s) => matchBundle(s.league, s.event_id, settings)));
  const byEvent = new Map(uniq.map((s, i) => [s.event_id, fetched[i]]));
  const bundles = input.selections.map((s) => byEvent.get(s.event_id) ?? null);
  for (let i = 0; i < input.selections.length; i++) {
    const s = input.selections[i];
    const b = bundles[i];
    if (!b) return { ok: false, status: 404, error: `Nie znaleziono meczu ${s.event_id}.` };
    const e = b.event;
    if (e.state !== "pre" || Date.parse(e.date) <= now) {
      return { ok: false, status: 409, error: `${e.home.name} – ${e.away.name}: mecz już się rozpoczął, typ jest zamknięty.` };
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
      event_id: e.id,
      league: e.league,
      league_name: e.leagueName,
      home: e.home.name,
      away: e.away.name,
      home_logo: e.home.logo,
      away_logo: e.away.logo,
      kickoff: e.date,
      market: hit.market.code,
      market_key: hit.market.key,
      market_label: hit.market.label,
      pick: hit.outcome.pick,
      pick_label: hit.outcome.label,
      line: hit.outcome.line ?? null,
      player_id: hit.outcome.playerId ?? null,
      player_name: hit.outcome.playerName ?? null,
      stat: hit.outcome.stat ?? null,
      odds: current,
      source: hit.market.source,
    });
  }

  if (changed.some((c) => c.odds === null)) {
    return { ok: false, status: 409, error: "Część typów nie jest już dostępna u bukmachera. Usuń je z kuponu.", changed };
  }
  if (changed.length && !input.acceptChanges) {
    return { ok: false, status: 409, error: "Kursy się zmieniły. Sprawdź nowe kursy i potwierdź ponownie.", changed };
  }

  const { data, error } = await supabaseAdmin().rpc("place_bet" as never, {
    p_user: userId,
    p_stake: round2(input.stake),
    p_selections: rows,
  } as never);
  if (error) return { ok: false, status: 400, error: error.message };
  return { ok: true, betId: String(data) };
}
