/**
 * "Miejsce" typu na kuponie. Dwa typy o tym samym miejscu wykluczają się
 * (np. 1 i X w tym samym meczu, Powyżej i Poniżej tej samej linii, ten sam zawodnik 1+ i 2+ asyst).
 * Różne rynki z jednego meczu (wynik + gole + strzelec) można łączyć – kreator zakładów.
 */
const PLAYER_MARKETS = ["ANY_GOAL", "GOAL_2PLUS", "RED_CARD", "PLAYER_STAT"];

export function selectionSlot(eventId: string, marketKey: string, pick: string): string {
  const base = marketKey.split(":")[0];
  if (PLAYER_MARKETS.includes(base) && pick !== "NONE") return `${eventId}|${marketKey}|${pick.split(":")[0]}`;
  // OU:2.5 i OU:3.5 to osobne rynki, ale razem dają sprzeczne lub zbędne typy – jeden typ liczby goli na mecz
  if (base === "OU") return `${eventId}|OU`;
  return `${eventId}|${marketKey}`;
}
