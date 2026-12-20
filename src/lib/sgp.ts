/**
 * Kreator zakładów (kilka typów z jednego meczu) – wycena z uwzględnieniem korelacji,
 * tak jak robią to bukmacherzy.
 *
 * 1. Z prawdziwych kursów bukmachera na wynik 1X2 i liczbę goli dopasowujemy model Poissona:
 *    oczekiwane gole gospodarzy (λh) i gości (λa).
 * 2. Z kursów „strzeli gola” (albo „pierwszy strzelec” / „2+ gole”) wyznaczamy udział zawodnika
 *    w golach jego drużyny.
 * 3. Liczymy dokładnie (bez losowania) prawdopodobieństwo, że wszystkie typy wejdą RAZEM,
 *    oraz prawdopodobieństwo każdego typu osobno.
 * 4. Współczynnik korelacji c = P(razem) / Π P(osobno).
 *    Kurs kreatora = Π (kursy bukmachera) / c.
 *    Typy niezależne → c = 1 (kurs się nie zmienia). Typy powiązane dodatnio → kurs niższy.
 *    Typy, które nie mogą wejść razem → kupon odrzucony.
 */
import type { Market, MarketCode } from "./types";

export type Leg = {
  market: MarketCode;
  marketKey: string;
  pick: string;
  line: number | null;
  playerId: string | null;
  odds: number;
};

export type GroupQuote = {
  /** współczynnik korelacji (1 = niezależne) */
  factor: number;
  impossible: boolean;
  /** ile typów weszło do modelu (pozostałe traktowane jako niezależne) */
  modeled: number;
  /** indeksy typów, które weszły do modelu */
  modeledIdx: number[];
  note: string | null;
};

const MODELED = new Set<MarketCode>(["1X2", "HT_1X2", "OU", "BTTS", "ANY_GOAL", "GOAL_2PLUS", "FIRST_GOAL", "LAST_GOAL"]);
const KMAX = 10;
const FIRST_HALF_SHARE = 0.45; // ok. 45% goli pada w 1. połowie
const MAX_PLAYERS = 4;

/* ---------------- Poisson ---------------- */

function poissonTable(l: number): number[] {
  const t = new Array(KMAX + 1);
  let p = Math.exp(-l);
  for (let k = 0; k <= KMAX; k++) {
    t[k] = p;
    p = (p * l) / (k + 1);
  }
  return t;
}

const fitCache = new Map<string, { lh: number; la: number }>();

/** Dopasuj λh, λa do kursów 1X2 (i linii goli, jeśli jest). */
export function fitLambdas(markets: Market[]): { lh: number; la: number } | null {
  const m1 = markets.find((m) => m.code === "1X2");
  if (!m1 || m1.outcomes.length !== 3) return null;
  const o = Object.fromEntries(m1.outcomes.map((x) => [x.pick, 1 / x.odds]));
  const s = o["1"] + o["X"] + o["2"];
  const target = { h: o["1"] / s, d: o["X"] / s, a: o["2"] / s };
  const ou = markets.find((m) => m.code === "OU");
  let line: number | null = null, pOver: number | null = null;
  if (ou) {
    const ov = ou.outcomes.find((x) => x.pick === "O"), un = ou.outcomes.find((x) => x.pick === "U");
    if (ov && un && ov.line !== undefined && ov.line !== null) {
      line = ov.line;
      pOver = (1 / ov.odds) / (1 / ov.odds + 1 / un.odds);
    }
  }
  const key = `${target.h.toFixed(4)}|${target.d.toFixed(4)}|${line}|${pOver?.toFixed(4)}`;
  const hit = fitCache.get(key);
  if (hit) return hit;

  const err = (lh: number, la: number) => {
    const th = poissonTable(lh), ta = poissonTable(la);
    let ph = 0, pd = 0, pa = 0, po = 0;
    for (let i = 0; i <= KMAX; i++) for (let j = 0; j <= KMAX; j++) {
      const p = th[i] * ta[j];
      if (i > j) ph += p; else if (i === j) pd += p; else pa += p;
      if (line !== null && i + j > line) po += p;
    }
    let e = (ph - target.h) ** 2 + (pd - target.d) ** 2 + (pa - target.a) ** 2;
    if (pOver !== null) e += (po - pOver) ** 2;
    return e;
  };
  let best = { lh: 1.4, la: 1.1, e: Infinity };
  for (let lh = 0.15; lh <= 4.0; lh += 0.05) for (let la = 0.15; la <= 4.0; la += 0.05) {
    const e = err(lh, la);
    if (e < best.e) best = { lh, la, e };
  }
  const c = { ...best };
  for (let lh = c.lh - 0.05; lh <= c.lh + 0.05; lh += 0.01) for (let la = c.la - 0.05; la <= c.la + 0.05; la += 0.01) {
    if (lh <= 0.05 || la <= 0.05) continue;
    const e = err(lh, la);
    if (e < best.e) best = { lh, la, e };
  }
  const res = { lh: Math.round(best.lh * 1000) / 1000, la: Math.round(best.la * 1000) / 1000 };
  fitCache.set(key, res);
  return res;
}

/* ---------------- Udział zawodnika w golach drużyny ---------------- */

type Player = { id: string; side: "home" | "away"; r: number };

function playerRate(pid: string, markets: Market[], lam: { lh: number; la: number }): Player | null {
  const find = (code: MarketCode) => markets.find((m) => m.code === code)?.outcomes.find((o) => o.playerId === pid);
  const any = find("ANY_GOAL"), first = find("FIRST_GOAL"), two = find("GOAL_2PLUS");
  const side = (any ?? first ?? two)?.teamSide;
  if (!side) return null;
  const l = side === "home" ? lam.lh : lam.la;
  const total = lam.lh + lam.la;
  let r: number | null = null;
  if (any) {
    // kursy na strzelców mają dużą marżę – zdejmujemy ją w przybliżeniu
    const p = Math.min(0.95, 1 / any.odds / 1.1);
    r = -Math.log(1 - p) / l;
  } else if (first) {
    const p = 1 / first.odds / 1.15;
    r = (p * total) / (l * (1 - Math.exp(-total)));
  } else if (two) {
    const p = Math.min(0.9, 1 / two.odds / 1.1);
    let lo = 0, hi = 1;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2, x = mid * l;
      if (1 - Math.exp(-x) * (1 + x) < p) lo = mid; else hi = mid;
    }
    r = (lo + hi) / 2;
  }
  if (r === null || !Number.isFinite(r)) return null;
  return { id: pid, side, r: Math.min(0.9, Math.max(0.002, r)) };
}

/* ---------------- Rozkład goli zawodników przy danej liczbie goli drużyny ---------------- */

type Alloc = { x: number[]; p: number };

const factorial: number[] = [1];
for (let i = 1; i <= 30; i++) factorial[i] = factorial[i - 1] * i;

/** Wszystkie podziały n goli drużyny między wybranych zawodników (reszta = inni), z prawdopodobieństwem. */
function allocations(n: number, rates: number[]): Alloc[] {
  const rest = Math.max(0, 1 - rates.reduce((a, b) => a + b, 0));
  const out: Alloc[] = [];
  const x = new Array(rates.length).fill(0);
  const rec = (i: number, left: number) => {
    if (i === rates.length) {
      let p = factorial[n] / factorial[left] * rest ** left;
      for (let k = 0; k < rates.length; k++) p *= rates[k] ** x[k] / factorial[x[k]];
      out.push({ x: [...x], p });
      return;
    }
    for (let v = 0; v <= left; v++) {
      x[i] = v;
      rec(i + 1, left - v);
    }
    x[i] = 0;
  };
  rec(0, n);
  return out;
}

/* ---------------- Wycena grupy typów z jednego meczu ---------------- */

type Cond = {
  score: ((h1: number, a1: number, H: number, A: number) => boolean)[];
  needHalves: boolean;
  any: { idx: number; min: number }[];
  first: number | "NONE" | null;
  last: number | "NONE" | null;
};

function emptyCond(): Cond {
  return { score: [], needHalves: false, any: [], first: null, last: null };
}

function addLeg(c: Cond, leg: Leg, pidx: Map<string, number>): boolean {
  switch (leg.market) {
    case "1X2":
      c.score.push((_h1, _a1, H, A) => (leg.pick === "1" ? H > A : leg.pick === "2" ? H < A : H === A));
      return true;
    case "HT_1X2":
      c.needHalves = true;
      c.score.push((h1, a1) => (leg.pick === "1" ? h1 > a1 : leg.pick === "2" ? h1 < a1 : h1 === a1));
      return true;
    case "OU": {
      const line = Number(leg.line);
      c.score.push((_h1, _a1, H, A) => (leg.pick === "O" ? H + A > line : H + A < line));
      return true;
    }
    case "BTTS":
      c.score.push((_h1, _a1, H, A) => (leg.pick === "Y" ? H > 0 && A > 0 : H === 0 || A === 0));
      return true;
    case "ANY_GOAL":
    case "GOAL_2PLUS": {
      const i = leg.playerId ? pidx.get(leg.playerId) : undefined;
      if (i === undefined) return false;
      c.any.push({ idx: i, min: leg.market === "ANY_GOAL" ? 1 : 2 });
      return true;
    }
    case "FIRST_GOAL":
    case "LAST_GOAL": {
      const v = leg.pick === "NONE" ? "NONE" : leg.playerId ? pidx.get(leg.playerId) : undefined;
      if (v === undefined) return false;
      if (leg.market === "FIRST_GOAL") c.first = v; else c.last = v;
      return true;
    }
  }
  return false;
}

function probability(c: Cond, lam: { lh: number; la: number }, players: Player[]): number {
  const homeIdx = players.map((p, i) => (p.side === "home" ? i : -1)).filter((i) => i >= 0);
  const awayIdx = players.map((p, i) => (p.side === "away" ? i : -1)).filter((i) => i >= 0);
  const usesPlayers = c.any.length > 0 || c.first !== null || c.last !== null;

  // P(warunki zawodników | H, A) – liczone raz dla każdej pary wyników
  const memo = new Map<number, number>();
  const playerCond = (H: number, A: number): number => {
    if (!usesPlayers) return 1;
    const k = H * 100 + A;
    const m = memo.get(k);
    if (m !== undefined) return m;
    const N = H + A;
    const ha = allocations(H, homeIdx.map((i) => players[i].r));
    const aa = allocations(A, awayIdx.map((i) => players[i].r));
    let total = 0;
    for (const h of ha) for (const a of aa) {
      const x = new Array(players.length).fill(0);
      homeIdx.forEach((pi, k2) => (x[pi] = h.x[k2]));
      awayIdx.forEach((pi, k2) => (x[pi] = a.x[k2]));
      let ok = 1;
      for (const r of c.any) if (x[r.idx] < r.min) { ok = 0; break; }
      if (!ok) continue;
      let order = 1;
      const f = c.first, l = c.last;
      if (f === "NONE" || l === "NONE") order = N === 0 ? 1 : 0;
      if (order && f !== null && f !== "NONE" && l !== null && l !== "NONE") {
        if (N === 0) order = 0;
        else if (N === 1) order = f === l ? x[f] : 0;
        else order = (x[f] * (x[l] - (f === l ? 1 : 0))) / (N * (N - 1));
      } else if (order && f !== null && f !== "NONE") order = N === 0 ? 0 : x[f] / N;
      else if (order && l !== null && l !== "NONE") order = N === 0 ? 0 : x[l] / N;
      total += h.p * a.p * order;
    }
    memo.set(k, total);
    return total;
  };

  let p = 0;
  if (c.needHalves) {
    const h1 = poissonTable(lam.lh * FIRST_HALF_SHARE), h2 = poissonTable(lam.lh * (1 - FIRST_HALF_SHARE));
    const a1 = poissonTable(lam.la * FIRST_HALF_SHARE), a2 = poissonTable(lam.la * (1 - FIRST_HALF_SHARE));
    const K = 7;
    for (let i1 = 0; i1 <= K; i1++) for (let j1 = 0; j1 <= K; j1++) for (let i2 = 0; i2 <= K; i2++) for (let j2 = 0; j2 <= K; j2++) {
      const H = i1 + i2, A = j1 + j2;
      if (!c.score.every((f) => f(i1, j1, H, A))) continue;
      p += h1[i1] * a1[j1] * h2[i2] * a2[j2] * playerCond(H, A);
    }
  } else {
    const th = poissonTable(lam.lh), ta = poissonTable(lam.la);
    for (let H = 0; H <= KMAX; H++) for (let A = 0; A <= KMAX; A++) {
      if (!c.score.every((f) => f(0, 0, H, A))) continue;
      p += th[H] * ta[A] * playerCond(H, A);
    }
  }
  return p;
}

/** Wycena typów z JEDNEGO meczu. `markets` – aktualne rynki tego meczu (z prawdziwymi kursami). */
export function quoteGroup(legs: Leg[], markets: Market[]): GroupQuote {
  if (legs.length < 2) return { factor: 1, impossible: false, modeled: 0, modeledIdx: [], note: null };
  const lam = fitLambdas(markets);
  if (!lam) return { factor: 1, impossible: false, modeled: 0, modeledIdx: [], note: "Brak kursów 1X2 – kurs to iloczyn" };

  const playerIds = [...new Set(legs.filter((l) => l.playerId && MODELED.has(l.market)).map((l) => l.playerId!))].slice(0, MAX_PLAYERS);
  const players: Player[] = [];
  for (const id of playerIds) {
    const p = playerRate(id, markets, lam);
    if (p) players.push(p);
  }
  // suma udziałów w drużynie nie może przekroczyć 100%
  for (const side of ["home", "away"] as const) {
    const sum = players.filter((p) => p.side === side).reduce((a, p) => a + p.r, 0);
    if (sum > 0.95) for (const p of players) if (p.side === side) p.r *= 0.95 / sum;
  }
  const pidx = new Map(players.map((p, i) => [p.id, i]));

  const joint = emptyCond();
  const singles: number[] = [];
  let modeled = 0;
  const modeledIdx: number[] = [];
  for (const [li, leg] of legs.entries()) {
    if (!MODELED.has(leg.market)) continue;
    const one = emptyCond();
    if (!addLeg(one, leg, pidx)) continue;
    // pierwszy/ostatni strzelec: dwa różne typy na to samo miejsce się wykluczają
    if ((leg.market === "FIRST_GOAL" && joint.first !== null) || (leg.market === "LAST_GOAL" && joint.last !== null)) {
      return { factor: 1, impossible: true, modeled, modeledIdx, note: "Te typy nie mogą wejść razem" };
    }
    addLeg(joint, leg, pidx);
    singles.push(probability(one, lam, players));
    modeled++;
    modeledIdx.push(li);
  }
  if (modeled < 2) return { factor: 1, impossible: false, modeled, modeledIdx: [], note: null };
  const pj = probability(joint, lam, players);
  const prod = singles.reduce((a, b) => a * b, 1);
  if (pj < 1e-6) return { factor: 1, impossible: true, modeled, modeledIdx, note: "Te typy nie mogą wejść razem" };
  const factor = Math.min(25, Math.max(0.2, pj / prod));
  return { factor: Math.round(factor * 10000) / 10000, impossible: false, modeled, modeledIdx, note: null };
}

/** Kursy po korelacji: współczynnik rozkładamy po równo na typy z modelu (iloczyn = kurs kreatora). */
export function applyFactor(legs: Leg[], q: GroupQuote): number[] {
  if (q.factor === 1 || !q.modeledIdx.length) return legs.map((l) => l.odds);
  const per = Math.pow(q.factor, 1 / q.modeledIdx.length);
  return legs.map((l, i) => (q.modeledIdx.includes(i) ? Math.max(1.001, Math.round((l.odds / per) * 1000) / 1000) : l.odds));
}
