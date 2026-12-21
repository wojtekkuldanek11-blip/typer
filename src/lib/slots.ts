/**
 * „Miejsca” typu na kuponie. Dwa typy, które dzielą choć jedno miejsce, nie mogą być razem na kuponie:
 *  - wykluczają się (1 i X w tym samym meczu, Powyżej i Poniżej, dwóch różnych „pierwszych strzelców”),
 *  - albo jeden prawie przesądza drugi (Nico Williams strzeli gola + Nico Williams 1+ celny strzał,
 *    strzeli gola + strzeli 2 gole, pierwszy strzelec + strzeli gola, kartka + czerwona kartka).
 * Różne rynki z jednego meczu (wynik + gole + strzelec) można łączyć – kreator zakładów.
 */
const SCORING = new Set(["ANY_GOAL", "GOAL_2PLUS", "GOAL_3PLUS", "FIRST_GOAL", "LAST_GOAL"]);
const SHOTS = new Set(["PLAYER_STAT:shotsOnTarget", "PLAYER_STAT:totalShots"]);
const CARDS = new Set(["CARD", "RED_CARD"]);

export function selectionSlots(eventId: string, marketKey: string, pick: string): string[] {
  const base = marketKey.split(":")[0];
  const player = pick === "NONE" ? null : pick.split(":")[0];
  const slots: string[] = [];

  // jeden typ na dany rynek (dla rynków zawodników: na danego zawodnika)
  if (base === "OU") slots.push(`${eventId}|OU`);
  else if (base === "HANDICAP") slots.push(`${eventId}|HANDICAP`);
  else if (base === "FIRST_GOAL" || base === "LAST_GOAL") slots.push(`${eventId}|${base}`);
  else if (player && (SCORING.has(base) || CARDS.has(base) || base === "PLAYER_STAT")) slots.push(`${eventId}|${marketKey}|${player}`);
  else slots.push(`${eventId}|${marketKey}`);

  // ten sam zawodnik: gol / strzały to jedna rodzina, kartki to druga
  if (player && (SCORING.has(base) || SHOTS.has(marketKey))) slots.push(`${eventId}|player-scoring|${player}`);
  if (player && CARDS.has(base)) slots.push(`${eventId}|player-cards|${player}`);
  return slots;
}

/** Pierwsze „miejsce” – zachowane dla zgodności. */
export function selectionSlot(eventId: string, marketKey: string, pick: string): string {
  return selectionSlots(eventId, marketKey, pick)[0];
}

/** Czy dwa typy wolno mieć razem na kuponie. */
export function clash(a: { event_id: string; market_key: string; pick: string }, b: { event_id: string; market_key: string; pick: string }): boolean {
  if (a.event_id !== b.event_id) return false;
  const sa = new Set(selectionSlots(a.event_id, a.market_key, a.pick));
  return selectionSlots(b.event_id, b.market_key, b.pick).some((s) => sa.has(s));
}
