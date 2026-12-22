/**
 * Wykup kuponu (cash out).
 *
 * Wartość = stawka w grze × Π (wartość oczekiwana typów z każdego meczu) × (1 − marża).
 *  - mecz przed startem: kurs z kuponu / aktualny kurs,
 *  - mecz w trakcie: z PRAWDZIWYCH kursów live bukmachera na wynik (i liczbę goli) dopasowujemy, ile goli
 *    jeszcze padnie, i liczymy szansę typów z uwzględnieniem obecnego wyniku,
 *  - typ już rozliczony jako wygrany liczy się po swoim kursie, zwrócony po 1,00.
 * Gdy bukmacher nie podaje kursu live albo rynek jest zawieszony, wykupu nie ma. Niczego nie zgadujemy.
 */
import type { MainOdds, MatchEvent } from "./types";

export const CASHOUT_MARGIN = 0.05;

export type CashLeg = { market: string; market_key: string; pick: string; line: number | null; player_id?: string | null; odds: number };

const KMAX = 9;
const pois = (l: number) => {
  const t: number[] = [];
  let p = Math.exp(-l);
  for (let k = 0; k <= KMAX; k++) { t.push(p); p = (p * l) / (k + 1); }
  return t;
};

/** Minuta z doliczonym czasem: "90'+4'" → 94. */
export function clockMinute(clock: string): number {
  const m = clock.match(/^(\d+)'?(?:\s*\+\s*(\d+))?/);
  return m ? Number(m[1]) + Number(m[2] ?? 0) : 0;
}

/** Czy zdarzenie było przed chwilą. Doliczony czas 1. połowy (45'+3') nie „wchodzi” w 2. połowę. */
export function justHappened(clock: string, at: string, within = 2): boolean {
  if (/^45'?\s*\+/.test(at) && !/^45/.test(clock)) return clockMinute(clock) < 45 + within;
  return clockMinute(clock) - clockMinute(at) < within;
}

/** Oczekiwana liczba goli do końca meczu, zgodna z kursami live przy obecnym wyniku. null = kursy nie pasują do wyniku (nieaktualne). */
export function fitRemaining(h0: number, a0: number, o: MainOdds): { lh: number; la: number } | null {
  if (!o.home || !o.draw || !o.away) return null;
  const inv = [1 / o.home, 1 / o.draw, 1 / o.away];
  const s = inv[0] + inv[1] + inv[2];
  if (s < 0.95 || s > 1.4) return null;
  const T = inv.map((x) => x / s);
  const line = o.total && o.total.line > h0 + a0 && o.total.line % 1 !== 0 ? o.total.line : null;
  const pOver = line !== null ? (1 / o.total!.over) / (1 / o.total!.over + 1 / o.total!.under) : 0;
  const err = (lh: number, la: number) => {
    const th = pois(lh), ta = pois(la);
    let h = 0, d = 0, a = 0, ov = 0;
    for (let i = 0; i <= KMAX; i++) for (let j = 0; j <= KMAX; j++) {
      const p = th[i] * ta[j], H = h0 + i, A = a0 + j;
      if (H > A) h += p; else if (H === A) d += p; else a += p;
      if (line !== null && H + A > line) ov += p;
    }
    return (h - T[0]) ** 2 + (d - T[1]) ** 2 + (a - T[2]) ** 2 + (line !== null ? 0.5 * (ov - pOver) ** 2 : 0);
  };
  let best = { lh: 0, la: 0, e: Infinity };
  const scan = (h1: number, h2: number, a1: number, a2: number, step: number) => {
    for (let lh = Math.max(0.002, h1); lh <= h2; lh += step) for (let la = Math.max(0.002, a1); la <= a2; la += step) {
      const e = err(lh, la);
      if (e < best.e) best = { lh, la, e };
    }
  };
  scan(0, 4.5, 0, 4.5, 0.1);
  scan(best.lh - 0.1, best.lh + 0.1, best.la - 0.1, best.la + 0.1, 0.02);
  scan(best.lh - 0.02, best.lh + 0.02, best.la - 0.02, best.la + 0.02, 0.004);
  return best.e > 0.006 ? null : { lh: best.lh, la: best.la };
}

/** Mnożnik typu przy końcowym wyniku H:A (kurs = wygrany, 1 = zwrot, 0 = przegrany). null = tego typu nie da się wycenić na żywo. */
function payoff(leg: CashLeg, H: number, A: number): number | null {
  const o = leg.odds, l = Number(leg.line), win = (b: boolean) => (b ? o : 0);
  const ou = (g: number) => (g === l ? 1 : win(leg.pick.startsWith("O") ? g > l : g < l));
  switch (leg.market) {
    case "1X2": return win(leg.pick === "1" ? H > A : leg.pick === "2" ? H < A : H === A);
    case "DC": return win(leg.pick === "1X" ? H >= A : leg.pick === "X2" ? H <= A : H !== A);
    case "DNB": return H === A ? 1 : win(leg.pick === "1" ? H > A : H < A);
    case "OU": return ou(H + A);
    case "TEAM_OU": return ou(leg.market_key.includes(":away") ? A : H);
    case "BTTS": return win(leg.pick === "Y" ? H > 0 && A > 0 : H === 0 || A === 0);
    case "BTTS_OR_O25": { const y = (H > 0 && A > 0) || H + A > 2.5; return win(leg.pick === "Y" ? y : !y); }
    case "HANDICAP": { const d = H + l - A; return d === 0 ? 1 : win(leg.pick === "1" ? d > 0 : d < 0); }
    case "CS": { const [h, a] = leg.pick.split("-").map(Number); return win(H === h && A === a); }
    default: return null;
  }
}

const NEED_GOALS: Record<string, number> = { ANY_GOAL: 1, GOAL_2PLUS: 2, GOAL_3PLUS: 3 };

export type LiveValue = { ok: true; value: number } | { ok: false; reason: string };

/** Oczekiwany mnożnik wszystkich typów z jednego TRWAJĄCEGO meczu (liczony łącznie, więc uwzględnia korelację). */
export function liveValue(e: MatchEvent, legs: CashLeg[]): LiveValue {
  const no = (reason: string): LiveValue => ({ ok: false, reason });
  if (/OVERTIME|EXTRA|SHOOTOUT|PENALT/.test(e.statusName) || /^(9[1-9]|1\d\d)/.test(e.clock)) return no("Wykup działa tylko w regulaminowym czasie gry.");
  if (!/HALFTIME/.test(e.statusName) && e.goals.some((g) => justHappened(e.clock, g.minute))) return no("Chwilowo zawieszone po golu.");
  if (e.home.score === null || e.away.score === null) return no("Brak aktualnego wyniku.");
  const scoreLegs: CashLeg[] = [];
  let sure = 1;
  for (const l of legs) {
    const need = NEED_GOALS[l.market];
    if (need) {
      const n = e.goals.filter((g) => !g.ownGoal && g.playerId && g.playerId === l.player_id && Number(g.minute.match(/^\d+/)?.[0] ?? 999) <= 90).length;
      if (n < need) return no("Na strzelców nie ma kursów na żywo.");
      sure *= l.odds;
      continue;
    }
    if (payoff(l, 0, 0) === null) return no("Na ten rodzaj zakładu nie ma kursów na żywo.");
    scoreLegs.push(l);
  }
  if (!scoreLegs.length) return { ok: true, value: sure };
  if (!e.liveOdds) return no("Bukmacher zawiesił kursy na ten mecz.");
  const lam = fitRemaining(e.home.score, e.away.score, e.liveOdds);
  if (!lam) return no("Kursy na żywo jeszcze się nie zaktualizowały.");
  const th = pois(lam.lh), ta = pois(lam.la);
  let v = 0;
  for (let i = 0; i <= KMAX; i++) for (let j = 0; j <= KMAX; j++) {
    let m = th[i] * ta[j];
    for (const l of scoreLegs) { m *= payoff(l, e.home.score + i, e.away.score + j)!; if (!m) break; }
    v += m;
  }
  if (v < 0.001) return no("Ten kupon nie ma już szans na wygraną.");
  return { ok: true, value: v * sure };
}

/** Kwota na rękę: marża, podatek od wygranej jak przy wypłacie, nigdy więcej niż możliwa wygrana. */
export function cashAmount(stakeNet: number, value: number, bet: { potential_return: number; win_tax_rate: number; win_tax_threshold: number }) {
  const gross = Math.round(stakeNet * value * (1 - CASHOUT_MARGIN) * 100) / 100;
  const tax = gross > bet.win_tax_threshold ? Math.round(gross * bet.win_tax_rate * 100) / 100 : 0;
  const amount = Math.min(Math.round((gross - tax) * 100) / 100, Math.round(bet.potential_return * 0.99 * 100) / 100);
  return { amount, tax };
}
