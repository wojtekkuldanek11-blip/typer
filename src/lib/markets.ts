import type { MainOdds, Market, MatchEvent, Outcome } from "./types";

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
  "To Receive a Red Card": { code: "RED_CARD", key: "RED_CARD", label: "Dostanie czerwoną kartkę" },
};

export function marketsFromMain(e: MatchEvent, odds: MainOdds | null): Market[] {
  if (!odds) return [];
  const out: Market[] = [];
  if (odds.home && odds.draw && odds.away) {
    out.push({
      code: "1X2", key: "1X2", label: "Wynik meczu (90 min)", group: "Wynik", source: odds.source,
      outcomes: [
        { pick: "1", label: e.home.name, odds: odds.home },
        { pick: "X", label: "Remis", odds: odds.draw },
        { pick: "2", label: e.away.name, odds: odds.away },
      ],
    });
  }
  if (odds.total) {
    const l = odds.total.line;
    out.push({
      code: "OU", key: `OU:${l}`, label: `Liczba goli ${fmtLine(l)}`, group: "Gole", source: odds.source,
      outcomes: [
        { pick: "O", label: `Powyżej ${fmtLine(l)}`, odds: odds.total.over, line: l },
        { pick: "U", label: `Poniżej ${fmtLine(l)}`, odds: odds.total.under, line: l },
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
    if (outcomes.length) out.push({ code: def.code, key: def.key, label: def.label, group: "Strzelcy", source, outcomes: sortOutcomes(outcomes) });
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
