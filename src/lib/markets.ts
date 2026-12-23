import type { MainOdds, Market, MarketCode, MatchEvent, Outcome } from "./types";
import { fitLambdas, modelProbability } from "./sgp";

export type PropLike = { type: string; athleteId: string | null; teamId: string | null; odds: number; target: number | null };
export type NameMap = Map<string, { name: string; teamId: string; position: string }>;

export const STAT_LABEL: Record<string, string> = {
  goalAssists: "Asysty zawodnika",
  shotsOnTarget: "Strzały celne zawodnika",
  totalShots: "Strzały zawodnika",
  foulsCommitted: "Faule zawodnika",
  offsides: "Spalone zawodnika",
  saves: "Obrony bramkarza",
};

/** Nazwy typów DraftKings -> statystyka ESPN, którą da się rozliczyć. */
const MILESTONE_STAT: Record<string, string> = {
  "Assists Milestones": "goalAssists",
  "Shots on Target Milestones": "shotsOnTarget",
  "Shots Milestones": "totalShots",
  "Fouls Committed Milestones": "foulsCommitted",
  "Offsides Milestones": "offsides",
  "Goalkeeper Saves Milestones": "saves",
};

const PLAYER_MARKETS: Record<string, { code: Market["code"]; key: string; label: string; none?: string }> = {
  "Anytime Goalscorer": { code: "ANY_GOAL", key: "ANY_GOAL", label: "Strzeli gola w meczu" },
  "First Goalscorer": { code: "FIRST_GOAL", key: "FIRST_GOAL", label: "Pierwszy strzelec", none: "Brak gola" },
  "Last Goalscorer": { code: "LAST_GOAL", key: "LAST_GOAL", label: "Ostatni strzelec", none: "Brak gola" },
  "To Score 2+ Goals": { code: "GOAL_2PLUS", key: "GOAL_2PLUS", label: "Strzeli 2 lub więcej goli" },
  "To Score 3+ Goals": { code: "GOAL_3PLUS", key: "GOAL_3PLUS", label: "Hat-trick (3+ gole)" },
  "To Receive a Card": { code: "CARD", key: "CARD", label: "Dostanie kartkę" },
  "To Receive a Red Card": { code: "RED_CARD", key: "RED_CARD", label: "Dostanie czerwoną kartkę" },
};

export function marketsFromMain(e: MatchEvent, odds: MainOdds | null): Market[] {
  if (!odds) return [];
  const out: Market[] = [];
  if (odds.home && odds.draw && odds.away) {
    out.push({
      code: "1X2", key: "1X2", label: "Wynik meczu (90 min)", group: "Wynik", source: odds.source,
      outcomes: [
        { pick: "1", label: e.home.name, odds: odds.home, open: odds.open?.home },
        { pick: "X", label: "Remis", odds: odds.draw, open: odds.open?.draw },
        { pick: "2", label: e.away.name, odds: odds.away, open: odds.open?.away },
      ],
    });
  }
  if (odds.total) {
    const l = odds.total.line;
    out.push({
      code: "OU", key: `OU:${l}`, label: `Liczba goli ${fmtLine(l)}`, group: "Gole", source: odds.source,
      outcomes: [
        { pick: "O", label: `Powyżej ${fmtLine(l)}`, odds: odds.total.over, open: odds.open?.over, line: l },
        { pick: "U", label: `Poniżej ${fmtLine(l)}`, odds: odds.total.under, open: odds.open?.under, line: l },
      ],
    });
  }
  if (odds.spread) {
    const l = odds.spread.line;
    const sign = (x: number) => (x > 0 ? `+${fmtLine(x)}` : fmtLine(x));
    out.push({
      code: "HANDICAP", key: `HANDICAP:${l}`, label: `Handicap (${e.home.short} ${sign(l)})`, group: "Wynik", source: odds.source,
      outcomes: [
        { pick: "1", label: `${e.home.name} (${sign(l)})`, odds: odds.spread.home, line: l },
        { pick: "2", label: `${e.away.name} (${sign(-l)})`, odds: odds.spread.away, line: l },
      ],
    });
  }
  return out;
}

export function fmtLine(l: number): string {
  return String(l).replace(".", ",");
}

export function marketsFromProps(e: MatchEvent, props: PropLike[], names: NameMap, source = "DraftKings (ESPN)"): Market[] {
  const byType = new Map<string, PropLike[]>();
  for (const p of props) {
    if (!byType.has(p.type)) byType.set(p.type, []);
    byType.get(p.type)!.push(p);
  }
  const out: Market[] = [];
  const side = (teamId: string | undefined) => (teamId === e.home.id ? "home" : teamId === e.away.id ? "away" : null);

  // Wynik 1. połowy
  const ht = byType.get("1st Half Moneyline");
  if (ht && ht.length === 3) {
    const h = ht.find((p) => p.teamId === e.home.id), a = ht.find((p) => p.teamId === e.away.id), d = ht.find((p) => !p.teamId);
    if (h && a && d) out.push({
      code: "HT_1X2", key: "HT_1X2", label: "Wynik 1. połowy", group: "Wynik", source,
      outcomes: [
        { pick: "1", label: e.home.name, odds: h.odds },
        { pick: "X", label: "Remis", odds: d.odds },
        { pick: "2", label: e.away.name, odds: a.odds },
      ],
    });
  }

  // Obie drużyny strzelą – DraftKings podaje dwie pozycje w kolejności: Tak, Nie
  const btts = byType.get("Both Teams To Score");
  if (btts && btts.length === 2 && !btts[0].teamId && !btts[1].teamId) {
    out.push({
      code: "BTTS", key: "BTTS", label: "Obie drużyny strzelą", group: "Gole", source,
      outcomes: [
        { pick: "Y", label: "Tak", odds: btts[0].odds },
        { pick: "N", label: "Nie", odds: btts[1].odds },
      ],
    });
  }

  // Linie powyżej/poniżej (DraftKings podaje osobno pozycje „powyżej” i „poniżej” bez etykiety –
  // rozpoznajemy je po tym, że kurs „powyżej” rośnie wraz z linią, a „poniżej” maleje)
  const ouMarkets: { type: string; code: MarketCode; label: (t: string) => string; group: Market["group"]; team?: "home" | "away" }[] = [
    { type: "1st Half Total", code: "HT_OU", label: () => "Gole w 1. połowie", group: "Połowy" },
    { type: "Team Total Goals", code: "TEAM_OU", label: (t) => `Gole – ${t}`, group: "Drużyny", team: "home" },
    { type: "Team Total Goals", code: "TEAM_OU", label: (t) => `Gole – ${t}`, group: "Drużyny", team: "away" },
    { type: "1st Half Team Total Goals", code: "HT_TEAM_OU", label: (t) => `Gole w 1. połowie – ${t}`, group: "Połowy", team: "home" },
    { type: "1st Half Team Total Goals", code: "HT_TEAM_OU", label: (t) => `Gole w 1. połowie – ${t}`, group: "Połowy", team: "away" },
    { type: "Total Corners", code: "CORNERS_OU", label: () => "Rzuty rożne w meczu", group: "Rożne" },
  ];
  for (const def of ouMarkets) {
    const teamId = def.team ? (def.team === "home" ? e.home.id : e.away.id) : null;
    const items = (byType.get(def.type) ?? []).filter((p) => p.target !== null && (teamId ? p.teamId === teamId : true));
    const lines = splitOverUnder(items);
    if (!lines.length) continue;
    const teamName = def.team === "home" ? e.home.name : def.team === "away" ? e.away.name : "";
    const keyBase = def.team ? `${def.code}:${def.team}` : def.code;
    const outcomes: Outcome[] = [];
    for (const l of lines) {
      outcomes.push({ pick: `O${l.line}`, label: `Powyżej ${fmtLine(l.line)}`, odds: l.over, line: l.line });
      outcomes.push({ pick: `U${l.line}`, label: `Poniżej ${fmtLine(l.line)}`, odds: l.under, line: l.line });
    }
    out.push({ code: def.code, key: keyBase, label: def.label(teamName), group: def.group, source, outcomes });
  }

  for (const [type, def] of Object.entries(PLAYER_MARKETS)) {
    const items = byType.get(type);
    if (!items?.length) continue;
    const outcomes: Outcome[] = [];
    const seen = new Set<string>();
    for (const p of items) {
      if (!p.athleteId) {
        if (def.none && !seen.has("NONE")) {
          seen.add("NONE");
          outcomes.push({ pick: "NONE", label: def.none, odds: p.odds });
        }
        continue;
      }
      const who = names.get(p.athleteId);
      if (!who || seen.has(p.athleteId)) continue;
      seen.add(p.athleteId);
      outcomes.push({ pick: p.athleteId, label: who.name, odds: p.odds, playerId: p.athleteId, playerName: who.name, teamSide: side(who.teamId) });
    }
    if (outcomes.length) out.push({ code: def.code, key: def.key, label: def.label, group: def.code === "CARD" || def.code === "RED_CARD" ? "Zawodnicy" : "Strzelcy", source, outcomes: sortOutcomes(outcomes) });
  }

  for (const [type, stat] of Object.entries(MILESTONE_STAT)) {
    const items = byType.get(type);
    if (!items?.length) continue;
    const outcomes: Outcome[] = [];
    const seen = new Set<string>();
    for (const p of items) {
      if (!p.athleteId || p.target === null || p.target < 1) continue;
      const who = names.get(p.athleteId);
      const k = `${p.athleteId}:${p.target}`;
      if (!who || seen.has(k)) continue;
      seen.add(k);
      outcomes.push({
        pick: k, label: `${who.name} – ${p.target}+`, odds: p.odds, line: p.target,
        playerId: p.athleteId, playerName: who.name, teamSide: side(who.teamId), stat,
      });
    }
    if (outcomes.length) out.push({ code: "PLAYER_STAT", key: `PLAYER_STAT:${stat}`, label: STAT_LABEL[stat], group: "Zawodnicy", source, outcomes: sortOutcomes(outcomes) });
  }
  return out;
}

function sortOutcomes(list: Outcome[]): Outcome[] {
  return list.sort((a, b) => (a.pick === "NONE" ? 1 : b.pick === "NONE" ? -1 : a.odds - b.odds));
}

/** Znajdź aktualny kurs wybranego typu. */
export function findOutcome(markets: Market[], marketKey: string, pick: string): { market: Market; outcome: Outcome } | null {
  const market = markets.find((m) => m.key === marketKey);
  const outcome = market?.outcomes.find((o) => o.pick === pick);
  return market && outcome ? { market, outcome } : null;
}

/** Pary „powyżej/poniżej” z pozycji DraftKings bez etykiet. Zwraca tylko linie, których jesteśmy pewni. */
export function splitOverUnder(items: PropLike[]): { line: number; over: number; under: number }[] {
  const byLine = new Map<number, number[]>();
  for (const p of items) {
    if (p.target === null) continue;
    if (!byLine.has(p.target)) byLine.set(p.target, []);
    byLine.get(p.target)!.push(p.odds);
  }
  const pairs = [...byLine.entries()].filter(([, v]) => v.length === 2).sort(([a], [b]) => a - b);
  if (pairs.length < 2) return []; // przy jednej linii nie da się rozpoznać, która pozycja to „powyżej”
  const first = pairs.map(([, v]) => v[0]);
  const second = pairs.map(([, v]) => v[1]);
  const inc = (a: number[]) => a.every((x, i) => i === 0 || x >= a[i - 1]);
  const dec = (a: number[]) => a.every((x, i) => i === 0 || x <= a[i - 1]);
  let overIdx: 0 | 1;
  if (inc(first) && dec(second)) overIdx = 0;
  else if (dec(first) && inc(second)) overIdx = 1;
  else return [];
  return pairs.map(([line, v]) => ({ line, over: v[overIdx], under: v[1 - overIdx] }))
    .filter((l) => 1 / l.over + 1 / l.under > 0.98 && 1 / l.over + 1 / l.under < 1.25);
}

/**
 * Rynki wyliczane z prawdziwych kursów bukmachera (model Poissona dopasowany do 1X2 i linii goli),
 * z marżą równą marży bukmachera na 1X2. Bukmacher nie podaje ich wprost, więc są oznaczone jako „wyliczone”.
 */
export function marketsDerived(e: MatchEvent, markets: Market[]): Market[] {
  const m1 = markets.find((m) => m.code === "1X2");
  const lam = fitLambdas(markets);
  if (!m1 || !lam) return [];
  const margin = m1.outcomes.reduce((a, o) => a + 1 / o.odds, 0); // np. 1.05
  const src = `wyliczone z kursów ${m1.source.replace(/ \(.*\)$/, "")}`;
  const price = (p: number) => (p <= 0.0005 ? null : Math.max(1.01, Math.round((1 / (p * margin)) * 100) / 100));
  const mk = (code: MarketCode, key: string, label: string, group: Market["group"], picks: { pick: string; label: string; line?: number }[], maxOdds = 151): Market | null => {
    const outcomes: Outcome[] = [];
    for (const pk of picks) {
      const o = price(modelProbability(code, key, pk.pick, pk.line ?? null, lam));
      if (o && o <= maxOdds) outcomes.push({ pick: pk.pick, label: pk.label, odds: o, line: pk.line ?? null });
    }
    return outcomes.length ? { code, key, label, group, source: src, outcomes, derived: true } : null;
  };
  const H = e.home.name, A = e.away.name;
  const res: (Market | null)[] = [
    mk("DC", "DC", "Podwójna szansa", "Wynik", [
      { pick: "1X", label: `${H} lub remis` }, { pick: "X2", label: `Remis lub ${A}` }, { pick: "12", label: `${H} lub ${A}` },
    ]),
    // „zakład bez remisu”: przy remisie zwrot – kurs = (1 − P(remis)) / P(wygrana)
    (() => {
      const pd = modelProbability("1X2", "1X2", "X", null, lam);
      const out: Outcome[] = [];
      for (const [pick, label] of [["1", H], ["2", A]] as const) {
        const pw = modelProbability("1X2", "1X2", pick, null, lam);
        if (pw > 0) out.push({ pick, label, odds: Math.max(1.01, Math.round(((1 - pd) / pw / margin) * 100) / 100) });
      }
      return out.length === 2 ? { code: "DNB" as const, key: "DNB", label: "Zakład bez remisu (remis = zwrot)", group: "Wynik" as const, source: src, outcomes: out, derived: true } : null;
    })(),
    mk("FIRST_TEAM", "FIRST_TEAM", "Pierwszy gol – drużyna", "Gole", [
      { pick: "1", label: H }, { pick: "NONE", label: "Brak gola" }, { pick: "2", label: A },
    ]),
    mk("SH_1X2", "SH_1X2", "Wynik 2. połowy", "Połowy", [
      { pick: "1", label: H }, { pick: "X", label: "Remis" }, { pick: "2", label: A },
    ]),
    mk("BTTS_OR_O25", "BTTS_OR_O25", "Obie strzelą lub powyżej 2,5 gola", "Gole", [
      { pick: "Y", label: "Tak" }, { pick: "N", label: "Nie" },
    ]),
    mk("CS", "CS", "Dokładny wynik", "Wynik",
      [0, 1, 2, 3, 4].flatMap((h) => [0, 1, 2, 3, 4].map((a) => ({ pick: `${h}-${a}`, label: `${h}:${a}` }))), 251),
  ];
  // Podwójna szansa i inne pokrywają się z prawdziwymi rynkami? Nie dodajemy duplikatów.
  return res.filter((m): m is Market => !!m && !markets.some((x) => x.key === m.key));
}
