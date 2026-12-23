/** Obliczenia do zabaw w grupie i statystyk. Bez sieci i bazy, więc łatwo je przetestować. */
import type { BetRow } from "./db-types";
import { MARKET_GROUP, profitOf, splitProfit, streaks } from "./analytics";
import type { StandingGroup } from "./types";

/* ---------------- Typer ---------------- */

export type Score = { h: number; a: number };
export type TipResult = Score | { void: true };
const sign = (s: Score) => Math.sign(s.h - s.a);

/** 3 punkty za dokładny wynik, 1 za zwycięzcę (albo remis), 0 za pudło. null = mecz bez wyniku lub przełożony. */
export function tipPoints(tip: Score, res: TipResult | undefined): number | null {
  if (!res || "void" in res) return null;
  if (tip.h === res.h && tip.a === res.a) return 3;
  return sign(tip) === sign(res) ? 1 : 0;
}

/* ---------------- Sezon miesięczny ---------------- */

export const SEASON_START = 10_000;
const monthFmt = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw", year: "numeric", month: "2-digit" });
export const monthKey = (iso: string | number | Date) => monthFmt.format(new Date(iso));
export function prevMonth(month: string) {
  const [y, m] = month.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

export type SeasonLine = { balance: number; counted: number; skipped: number; pending: number; won: number; lost: number };

/**
 * Saldo sezonu: każdy zaczyna z 10 000, a kupony z danego miesiąca odtwarzamy po kolei.
 * Kupon droższy niż saldo sezonu w chwili postawienia się nie liczy, więc większy portfel nie daje przewagi.
 */
export function seasonLine(bets: BetRow[], month: string): SeasonLine {
  const own = bets.filter((b) => monthKey(b.placed_at) === month && b.status !== "cancelled").sort((a, b) => a.placed_at.localeCompare(b.placed_at));
  const r: SeasonLine = { balance: SEASON_START, counted: 0, skipped: 0, pending: 0, won: 0, lost: 0 };
  const back: { at: number; sum: number }[] = [];
  const collect = (until: number) => {
    for (let i = back.length - 1; i >= 0; i--) if (back[i].at <= until) { r.balance += back[i].sum; back.splice(i, 1); }
  };
  for (const b of own) {
    collect(Date.parse(b.placed_at));
    if (b.stake > r.balance + 0.001) { r.skipped++; continue; }
    r.balance -= b.stake;
    r.counted++;
    if (b.status === "pending" || !b.settled_at) r.pending++;
    else back.push({ at: Date.parse(b.settled_at), sum: b.payout });
    if (b.status === "won") r.won++;
    if (b.status === "lost") r.lost++;
  }
  collect(Infinity);
  r.balance = Math.round(r.balance * 100) / 100;
  return r;
}

/* ---------------- Typy na cały sezon ---------------- */

export type Named = { id: string; name: string; logo?: string | null };
export type PoolResult = { champion: Named; relegated: Named[]; scorers: Named[]; final: boolean };
export type SeasonTip = { champion: Named; relegated: Named[]; scorer: Named | null };
export const POOL_POINTS = { champion: 5, relegated: 2, scorer: 5 };

/** Stan na dziś z tabeli. final = każda drużyna rozegrała wszystkie mecze (każdy z każdym dwa razy). */
export function poolState(table: StandingGroup[], goals: { id: string; name: string; value: number }[]): PoolResult | null {
  const rows = table[0]?.rows ?? [];
  if (rows.length < 10) return null;
  const n = (r: (typeof rows)[number]): Named => ({ id: r.teamId, name: r.name, logo: r.logo });
  // niektóre ligi (np. saudyjska) nie mają w ESPN oznaczonych stref: wtedy spadają trzy ostatnie drużyny
  const down = rows.some((r) => r.zone) ? rows.filter((r) => r.zone?.label === "Spadek") : rows.slice(-3);
  const top = goals.length ? Math.max(...goals.map((g) => g.value)) : 0;
  return {
    champion: n(rows[0]),
    relegated: down.map(n),
    scorers: top > 0 ? goals.filter((g) => g.value === top).map((g) => ({ id: g.id, name: g.name })) : [],
    final: rows.every((r) => r.played >= 2 * (rows.length - 1)),
  };
}

export function poolPoints(t: SeasonTip, r: PoolResult): number {
  const down = new Set(r.relegated.map((x) => x.id));
  return (t.champion.id === r.champion.id ? POOL_POINTS.champion : 0)
    + t.relegated.filter((x) => down.has(x.id)).length * POOL_POINTS.relegated
    + (t.scorer && r.scorers.some((x) => x.id === t.scorer!.id) ? POOL_POINTS.scorer : 0);
}

/* ---------------- Kupon systemowy ---------------- */

export function combinations(n: number, k: number) {
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
}

/** Suma iloczynów po k z podanych liczb. */
export function systemSum(values: number[], k: number) {
  const e = [1, ...Array<number>(k).fill(0)];
  for (const v of values) for (let j = k; j >= 1; j--) e[j] += e[j - 1] * v;
  return e[k];
}

/** Średni kurs systemu: tyle razy mnoży się stawka w grze, gdy wejdą wszystkie typy. */
export const systemOdds = (odds: number[], k: number) => systemSum(odds, k) / combinations(odds.length, k);

/** Najgorsza trafiona wersja: wchodzi dokładnie k typów o najniższych kursach. */
export function systemWorst(odds: number[], k: number) {
  return [...odds].sort((a, b) => a - b).slice(0, k).reduce((a, x) => a * x, 1) / combinations(odds.length, k);
}

/* ---------------- Zabrakło jednego ---------------- */

export type NearMiss = { bet: BetRow; missed: BetRow["bet_selections"][number]; wouldPay: number };

/** Przegrane kupony, na których nie wszedł dokładnie jeden typ. Kwota po podatkach, tak jak na kuponie. */
export function nearMisses(bets: BetRow[]): NearMiss[] {
  return bets.flatMap((b) => {
    if (b.status !== "lost" || b.kind === "system" || b.bet_selections.length < 2) return [];
    const lost = b.bet_selections.filter((s) => s.status === "lost");
    // po pierwszym pudle kupon się zamyka, więc reszta typów może nie mieć jeszcze wyniku
    if (lost.length !== 1 || b.bet_selections.some((s) => s.status === "pending")) return [];
    const odds = b.bet_selections.reduce((a, s) => a * (s.status === "void" ? 1 : s.odds), 1);
    const full = (b.stake_net ?? b.stake) * odds;
    const wouldPay = b.bet_selections.some((s) => s.status === "void") ? (b.win_tax_rate && full > 2280 ? full * (1 - b.win_tax_rate) : full) : b.potential_return;
    return [{ bet: b, missed: lost[0], wouldPay: Math.round(wouldPay * 100) / 100 }];
  });
}

/* ---------------- Mocne strony ---------------- */

export type Insight = { tone: "good" | "bad" | "info"; text: string };
const MIN = 5;

/** Zdania o tym, co wychodzi, a co nie. Dopiero od 5 typów, bo z mniejszej liczby nic nie wynika. */
export function insights(bets: BetRow[], fmt: (n: number) => string): Insight[] {
  const out: Insight[] = [];
  const market = (s: BetRow["bet_selections"][number]) => MARKET_GROUP[s.market] ?? s.market_label;
  const pick = (rows: ReturnType<typeof splitProfit>, dir: 1 | -1) => {
    const ok = rows.filter((r) => r.won + r.lost >= MIN && r.profit * dir > 0).sort((a, b) => (b.profit - a.profit) * dir);
    return ok[0] ?? null;
  };
  const leagues = splitProfit(bets, (s) => s.league_name), pairs = splitProfit(bets, (s) => `${market(s)}|${s.league_name}`), markets = splitProfit(bets, market);
  const bestL = pick(leagues, 1), worstP = pick(pairs, -1), bestM = pick(markets, 1), worstM = pick(markets, -1);
  if (bestL) out.push({ tone: "good", text: `Najlepiej idzie Ci ${bestL.key}: ${fmt(bestL.profit)}, trafione ${bestL.won} z ${bestL.won + bestL.lost} typów.` });
  if (bestM) out.push({ tone: "good", text: `Twój najlepszy zakład to „${bestM.key}”: ${fmt(bestM.profit)}.` });
  if (worstP) { const [m, l] = worstP.key.split("|"); out.push({ tone: "bad", text: `Najwięcej tracisz na „${m}” w ${l}: ${fmt(worstP.profit)}.` }); }
  else if (worstM) out.push({ tone: "bad", text: `Najwięcej tracisz na „${worstM.key}”: ${fmt(worstM.profit)}.` });
  const done = bets.filter((b) => b.status === "won" || b.status === "lost");
  const single = done.filter((b) => b.kind === "single"), acca = done.filter((b) => b.kind === "acca");
  if (single.length >= MIN && acca.length >= MIN) {
    const s = single.reduce((a, b) => a + profitOf(b), 0), k = acca.reduce((a, b) => a + profitOf(b), 0);
    out.push({ tone: "info", text: s > k ? `Pojedyncze wychodzą Ci lepiej niż AKO (${fmt(s)} i ${fmt(k)}).` : `AKO wychodzą Ci lepiej niż pojedyncze (${fmt(k)} i ${fmt(s)}).` });
  }
  const near = nearMisses(bets).length;
  if (near >= 3) out.push({ tone: "info", text: `W ${near} kuponach zabrakło Ci jednego typu. Krótsze AKO albo system mogłyby je uratować.` });
  return out;
}

/* ---------------- Odznaki ---------------- */

export type Badge = { id: string; icon: string; name: string; how: string; got: boolean; progress: number };

export function badges(bets: BetRow[]): Badge[] {
  const won = bets.filter((b) => b.status === "won"), placed = bets.filter((b) => b.status !== "cancelled");
  const s = streaks(bets);
  const max = (l: number[]) => l.reduce((a, b) => Math.max(a, b), 0);
  const legs = max(won.filter((b) => b.kind === "acca").map((b) => b.bet_selections.length));
  const odds = max(won.map((b) => b.total_odds)), gain = max(won.map(profitOf));
  const leagues = new Set(won.flatMap((b) => b.bet_selections.filter((x) => x.status === "won").map((x) => x.league))).size;
  const exact = bets.some((b) => b.bet_selections.some((x) => x.market === "CS" && x.status === "won")) ? 1 : 0;
  const live = won.filter((b) => b.bet_selections.some((x) => x.market_label.endsWith("na żywo") && x.status === "won")).length;
  const B = (id: string, icon: string, name: string, how: string, value: number, goal: number): Badge => ({ id, icon, name, how, got: value >= goal, progress: Math.min(1, value / goal) });
  return [
    B("first", "🎟️", "Pierwszy kupon", "Postaw kupon", placed.length, 1),
    B("win", "✅", "Pierwsza wygrana", "Wygraj kupon", won.length, 1),
    B("streak3", "🔥", "Rozgrzany", "3 wygrane z rzędu", s.bestWon, 3),
    B("streak5", "☄️", "Nie do zatrzymania", "5 wygranych z rzędu", s.bestWon, 5),
    B("odds5", "🎯", "Snajper", "Wygrana z kursem 5 lub wyższym", odds, 5),
    B("odds20", "🦄", "Jednorożec", "Wygrana z kursem 20 lub wyższym", odds, 20),
    B("acca5", "⛓️", "Mistrz AKO", "Trafione AKO z 5 typów", legs, 5),
    B("gain", "💰", "Gruba wygrana", "1000 monet zysku z jednego kuponu", gain, 1000),
    B("exact", "🔮", "Jasnowidz", "Trafiony dokładny wynik", exact, 1),
    B("live", "⚡", "Szybka ręka", "3 wygrane na żywo", live, 3),
    B("travel", "🌍", "Obieżyświat", "Trafione typy w 5 rozgrywkach", leagues, 5),
    B("hundred", "💯", "Setka", "100 postawionych kuponów", placed.length, 100),
  ];
}

/** Zysk narastająco, do wykresu na profilu. */
export function profitCurve(bets: BetRow[]) {
  let sum = 0;
  return bets.filter((b) => b.settled_at && b.status !== "pending" && b.status !== "cancelled")
    .sort((a, b) => a.settled_at!.localeCompare(b.settled_at!))
    .map((b) => ({ t: Date.parse(b.settled_at!), saldo: Math.round((sum += profitOf(b)) * 100) / 100 }));
}

/* ---------------- Mecz dnia i wyszukiwarka ---------------- */

const RANK = ["uefa.champions", "eng.1", "esp.1", "ita.1", "ger.1", "fra.1", "uefa.europa", "esp.copa_del_rey", "eng.fa", "ger.dfb_pokal", "ita.coppa_italia", "eng.league_cup"];

/** Najciekawszy mecz: najpierw ważność rozgrywek, potem najbardziej wyrównane kursy. */
export function pickMatchOfDay<T extends { league: string; id: string; odds: { home: number | null; away: number | null } | null }>(events: T[]): T | null {
  const score = (e: T) => {
    const r = RANK.indexOf(e.league);
    const gap = e.odds?.home && e.odds.away ? Math.abs(1 / e.odds.home - 1 / e.odds.away) : 1;
    return (r < 0 ? RANK.length : r) * 0.12 + gap;
  };
  return [...events].sort((a, b) => score(a) - score(b) || a.id.localeCompare(b.id))[0] ?? null;
}

export const plain = (s: string) => s.toLowerCase().replace(/ł/g, "l").replace(/ø/g, "o").replace(/ß/g, "ss").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
/** Potoczne i polskie nazwy, których ESPN nie zna. */
const ALIAS: Record<string, string> = { polska: "poland", niemcy: "germany", hiszpania: "spain", wlochy: "italy", anglia: "england", francja: "france", portugalia: "portugal", holandia: "netherlands", ukraina: "ukraine", czechy: "czechia", inter: "internazionale", bayern: "bayern munich", barca: "barcelona", "man city": "manchester city", "man utd": "manchester united", psg: "paris saint germain", bvb: "borussia dortmund", juve: "juventus", sporting: "sporting cp", lipsk: "rb leipzig", mediolan: "milan", rzym: "roma", neapol: "napoli", monachium: "bayern munich", marsylia: "marseille", sewilla: "sevilla", walencja: "valencia", lizbona: "benfica" };

/** Im wyżej, tym lepiej pasuje; 0 = nie pasuje. */
export function matchScore(query: string, name: string): number {
  const q = plain(query), n = plain(name);
  if (q.length < 2) return 0;
  const one = (x: string) => (n === x ? 100 : n.startsWith(x) ? 80 : n.split(" ").some((w) => w.startsWith(x)) ? 60 : x.length >= 3 && n.includes(x) ? 30 : 0);
  return Math.max(one(q), ALIAS[q] ? one(ALIAS[q]) : 0);
}
