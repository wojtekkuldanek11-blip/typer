import type { MatchDetail, MatchEvent, PlayerLine } from "./types";
import { minuteBase } from "./util";

export type GradeInput = {
  market: string;
  market_key?: string;
  pick: string;
  line: number | null;
  player_id: string | null;
  stat: string | null;
  kickoff: string;
};

export type GradeContext = {
  event: MatchEvent | null;
  detail: (Pick<MatchDetail, "halftime" | "lineups" | "hasPlayerStats"> & { corners?: MatchDetail["corners"] }) | null;
  now: number;
};

export type Grade = { status: "won" | "lost" | "void"; note: string } | null;

/** Po tylu godzinach od zakończenia meczu typ bez danych do rozliczenia dostaje zwrot. */
export const NO_DATA_VOID_HOURS = 72;

/** Czy mecz miał dogrywkę lub karne (zakłady dotyczą tylko 90 minut). */
export function wentExtra(e: MatchEvent): boolean {
  return /AET|PEN|EXTRA|SHOOTOUT/i.test(e.statusName) || e.goals.some((g) => minuteBase(g.minute) > 90);
}

/** Wynik po 90 minutach (bez dogrywki i karnych). */
export function regulationScore(e: MatchEvent): { home: number; away: number } | null {
  if (e.home.score === null || e.away.score === null) return null;
  if (!wentExtra(e)) return { home: e.home.score, away: e.away.score };
  // Wynik po 90 min liczymy z listy goli. W meczach małych klubów bywa niepełna – wtedy niczego nie zgadujemy.
  const listed = (id: string) => e.goals.filter((g) => g.teamId === id).length;
  if (listed(e.home.id) !== e.home.score || listed(e.away.id) !== e.away.score) return null;
  let home = 0, away = 0;
  for (const g of e.goals) {
    if (minuteBase(g.minute) > 90) continue;
    // gol samobójczy jest zapisany przy drużynie, która go zdobyła na tablicy wyników
    if (g.teamId === e.home.id) home++;
    else if (g.teamId === e.away.id) away++;
  }
  return { home, away };
}

function regulationGoals(e: MatchEvent) {
  return e.goals.filter((g) => minuteBase(g.minute) <= 90);
}

function findPlayer(detail: GradeContext["detail"], id: string): PlayerLine | null {
  for (const l of detail?.lineups ?? []) {
    const p = l.players.find((x) => x.id === id);
    if (p) return p;
  }
  return null;
}

/**
 * Rozlicza jeden typ. Zwraca null, gdy danych jest za mało (mecz trwa, brak potwierdzonego wyniku,
 * brak składów/statystyk) – wtedy typ czeka na kolejną próbę.
 */
export function gradeSelection(sel: GradeInput, ctx: GradeContext): Grade {
  const e = ctx.event;
  if (!e) return null;
  if (e.state === "void") return { status: "void", note: `Mecz nie odbył się (${e.statusDetail || e.statusName})` };
  if (!e.completed || e.state !== "post") return null;

  const hoursSince = (ctx.now - Date.parse(e.date)) / 3600_000 - 2;
  const noData = (why: string): Grade => (hoursSince > NO_DATA_VOID_HOURS ? { status: "void", note: `Zwrot: ${why}` } : null);

  const reg = regulationScore(e);
  if (!reg) return noData("brak potwierdzonego wyniku");
  const scoreTxt = `${reg.home}:${reg.away}`;

  // ESPN podaje statystyki razem z dogrywką. Gdy nie wiadomo, co było do 90. minuty, uczciwy jest zwrot.
  const extraVoid = (what: string): Grade => ({ status: "void", note: `Dogrywka: brak liczby ${what} do 90. minuty, zwrot` });

  const isOver = sel.pick.startsWith("O");
  const ouGrade = (value: number, label: string): Grade => {
    const line = Number(sel.line);
    if (!Number.isFinite(line)) return { status: "void", note: "Brak linii" };
    if (value === line) return { status: "void", note: `${label}: ${value} – równo z linią, zwrot` };
    return { status: isOver === value > line ? "won" : "lost", note: `${label}: ${value}` };
  };
  const side = (sel.market_key ?? "").includes(":away") ? "away" : "home";

  switch (sel.market) {
    case "1X2": {
      const r = reg.home > reg.away ? "1" : reg.home < reg.away ? "2" : "X";
      return { status: r === sel.pick ? "won" : "lost", note: `Wynik ${scoreTxt}` };
    }
    case "DC": {
      const ok = sel.pick === "1X" ? reg.home >= reg.away : sel.pick === "X2" ? reg.home <= reg.away : reg.home !== reg.away;
      return { status: ok ? "won" : "lost", note: `Wynik ${scoreTxt}` };
    }
    case "DNB": {
      if (reg.home === reg.away) return { status: "void", note: `Remis ${scoreTxt} – zwrot` };
      const r = reg.home > reg.away ? "1" : "2";
      return { status: r === sel.pick ? "won" : "lost", note: `Wynik ${scoreTxt}` };
    }
    case "CS": {
      const [h, a] = sel.pick.split("-").map(Number);
      return { status: reg.home === h && reg.away === a ? "won" : "lost", note: `Wynik ${scoreTxt}` };
    }
    case "HANDICAP": {
      const line = Number(sel.line);
      const diff = sel.pick === "1" ? reg.home + line - reg.away : reg.away - line - reg.home;
      if (diff === 0) return { status: "void", note: `Wynik ${scoreTxt} – handicap równy, zwrot` };
      return { status: diff > 0 ? "won" : "lost", note: `Wynik ${scoreTxt}` };
    }
    case "BTTS_OR_O25": {
      const y = (reg.home > 0 && reg.away > 0) || reg.home + reg.away > 2.5;
      return { status: (sel.pick === "Y") === y ? "won" : "lost", note: `Wynik ${scoreTxt}` };
    }
    case "FIRST_TEAM": {
      const goals = regulationGoals(e);
      if (!goals.length) return { status: sel.pick === "NONE" ? "won" : "lost", note: "Bez goli" };
      const first = goals[0].teamId === e.home.id ? "1" : goals[0].teamId === e.away.id ? "2" : null;
      if (!first) return noData("nie wiadomo, kto strzelił pierwszy");
      return { status: first === sel.pick ? "won" : "lost", note: `Pierwszy gol: ${goals[0].minute}` };
    }
    case "HT_1X2":
    case "SH_1X2":
    case "HT_OU":
    case "HT_TEAM_OU": {
      const ht = ctx.detail?.halftime;
      if (!ht) return noData("brak wyniku do przerwy");
      if (sel.market === "HT_OU") return ouGrade(ht.home + ht.away, "Gole w 1. połowie");
      if (sel.market === "HT_TEAM_OU") return ouGrade(side === "home" ? ht.home : ht.away, "Gole drużyny w 1. połowie");
      const [h, a] = sel.market === "HT_1X2" ? [ht.home, ht.away] : [reg.home - ht.home, reg.away - ht.away];
      const r = h > a ? "1" : h < a ? "2" : "X";
      return { status: r === sel.pick ? "won" : "lost", note: `${sel.market === "HT_1X2" ? "1. połowa" : "2. połowa"} ${h}:${a}` };
    }
    case "OU":
      return ouGrade(reg.home + reg.away, "Goli");
    case "TEAM_OU":
      return ouGrade(side === "home" ? reg.home : reg.away, "Gole drużyny");
    case "CORNERS_OU": {
      const c = ctx.detail?.corners;
      if (!c) return noData("brak liczby rzutów rożnych");
      if (wentExtra(e) && c.home + c.away > Number(sel.line)) return extraVoid("rzutów rożnych");
      return ouGrade(c.home + c.away, "Rzuty rożne");
    }
    case "BTTS": {
      const both = reg.home > 0 && reg.away > 0;
      return { status: (sel.pick === "Y") === both ? "won" : "lost", note: `Wynik ${scoreTxt}` };
    }
  }

  // ---- rynki zawodników: wymagają składów meczowych ----
  const goals = regulationGoals(e).filter((g) => !g.ownGoal);
  if (sel.pick === "NONE" && (sel.market === "FIRST_GOAL" || sel.market === "LAST_GOAL")) {
    return { status: goals.length === 0 ? "won" : "lost", note: goals.length ? `Gole: ${goals.length}` : "Bez goli" };
  }
  const pid = sel.player_id;
  if (!pid) return { status: "void", note: "Brak zawodnika" };
  if (!ctx.detail || !ctx.detail.lineups.length) return noData("brak składów meczowych");
  const player = findPlayer(ctx.detail, pid);
  if (!player || !player.played) return { status: "void", note: "Zawodnik nie zagrał – zwrot" };
  const mine = goals.filter((g) => g.playerId === pid).length;

  switch (sel.market) {
    case "ANY_GOAL":
      return { status: mine >= 1 ? "won" : "lost", note: `${player.name}: gole ${mine}` };
    case "GOAL_2PLUS":
      return { status: mine >= 2 ? "won" : "lost", note: `${player.name}: gole ${mine}` };
    case "GOAL_3PLUS":
      return { status: mine >= 3 ? "won" : "lost", note: `${player.name}: gole ${mine}` };
    case "CARD": {
      if (!ctx.detail.hasPlayerStats || !("yellowCards" in player.stats)) return noData("brak statystyk kartek");
      const cards = (player.stats.yellowCards ?? 0) + (player.stats.redCards ?? 0);
      if (cards > 0 && wentExtra(e) && !e.cards.some((c) => c.player === player.name && minuteBase(c.minute) <= 90)) return extraVoid("kartek");
      return { status: cards > 0 ? "won" : "lost", note: `${player.name}: kartki ${cards}` };
    }
    case "FIRST_GOAL":
      return goals.length
        ? { status: goals[0].playerId === pid ? "won" : "lost", note: `Pierwszy gol: ${goals[0].player} ${goals[0].minute}` }
        : { status: "lost", note: "Bez goli" };
    case "LAST_GOAL": {
      const last = goals[goals.length - 1];
      return last ? { status: last.playerId === pid ? "won" : "lost", note: `Ostatni gol: ${last.player} ${last.minute}` } : { status: "lost", note: "Bez goli" };
    }
    case "RED_CARD":
    case "PLAYER_STAT": {
      const stat = sel.market === "RED_CARD" ? "redCards" : sel.stat;
      const need = sel.market === "RED_CARD" ? 1 : Number(sel.line);
      if (!stat || !Number.isFinite(need)) return { status: "void", note: "Nieznana statystyka" };
      if (!ctx.detail.hasPlayerStats || !(stat in player.stats)) return noData("brak statystyk zawodnika");
      const v = player.stats[stat];
      if (v >= need && wentExtra(e) && !(sel.market === "RED_CARD" && e.cards.some((c) => c.red && c.player === player.name && minuteBase(c.minute) <= 90))) return extraVoid(sel.market === "RED_CARD" ? "kartek" : "zagrań zawodnika");
      return { status: v >= need ? "won" : "lost", note: `${player.name}: ${v}` };
    }
  }
  return { status: "void", note: "Nieobsługiwany rodzaj zakładu" };
}
