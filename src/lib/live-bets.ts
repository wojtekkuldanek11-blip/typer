/**
 * Zakłady na żywo. Tylko z PRAWDZIWYCH, bieżących kursów bukmachera (wynik meczu i liczba goli).
 * Dane docierają z opóźnieniem, dlatego: przerwa po golu i czerwonej kartce, zamknięcie w końcówce
 * oraz odczekanie kilku sekund i ponowne sprawdzenie meczu przed przyjęciem kuponu.
 */
import type { Market, MatchEvent } from "./types";
import { clockMinute, fitRemaining, justHappened } from "./cashout";
import { marketsFromMain } from "./markets";

export const LIVE_DELAY_MS = 6000;
export const LIVE_LAST_MINUTE = 85;

/** Dlaczego nie można teraz obstawiać trwającego meczu; null = można. */
export function liveBlock(e: MatchEvent): string | null {
  if (e.state !== "in") return "Mecz nie trwa.";
  if (/OVERTIME|EXTRA|SHOOTOUT|PENALT|END_OF_REG/.test(e.statusName)) return "Dogrywka, zakłady zamknięte";
  if (/DELAY|SUSPEND|INTERRUPT/.test(e.statusName)) return "Mecz przerwany";
  const half = /HALFTIME/.test(e.statusName);
  if (!half && !/^\d/.test(e.clock)) return "Brak czasu gry";
  if (!half && clockMinute(e.clock) >= LIVE_LAST_MINUTE) return "Końcówka, zakłady zamknięte";
  if (e.home.score === null || e.away.score === null) return "Brak aktualnego wyniku";
  // wynik już wzrósł, a gola nie ma jeszcze na liście zdarzeń (albo odwrotnie)
  if (e.goals.length !== e.home.score + e.away.score) return "Czekam na potwierdzenie gola";
  if (!half && e.goals.some((g) => justHappened(e.clock, g.minute))) return "Przerwa po golu";
  if (!half && e.cards.some((c) => c.red && justHappened(e.clock, c.minute))) return "Przerwa po czerwonej kartce";
  const o = e.liveOdds;
  // „implied” = bukmacher zdjął kurs na faworyta; wyliczonej liczby nie sprzedajemy jako kursu
  if (!o || o.implied) return "Bukmacher zawiesił kursy";
  if (!fitRemaining(e.home.score, e.away.score, o)) return "Kursy jeszcze się odświeżają";
  return null;
}

/** Rynki do obstawiania w trakcie meczu. */
export function liveMarkets(e: MatchEvent): Market[] {
  if (liveBlock(e) || !e.liveOdds) return [];
  const goals = (e.home.score ?? 0) + (e.away.score ?? 0);
  const total = e.liveOdds.total && e.liveOdds.total.line > goals ? e.liveOdds.total : null;
  return marketsFromMain(e, { ...e.liveOdds, total, spread: null })
    .map((m) => ({ ...m, label: `${m.label}, na żywo`, outcomes: m.outcomes.filter((o) => o.odds > 1.005) }))
    .filter((m) => m.outcomes.length > 1);
}

/** Stan meczu, który nie może się zmienić między kliknięciem a przyjęciem kuponu. */
export function liveState(e: MatchEvent): string {
  return `${e.home.score}:${e.away.score}|${e.goals.length}|${e.cards.filter((c) => c.red).length}`;
}
