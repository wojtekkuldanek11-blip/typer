import type { MatchDetail, MatchEvent, PlayerLine } from "./types";
import { minuteBase } from "./util";

export type GradeInput = {
  market: string;
  pick: string;
  line: number | null;
  player_id: string | null;
  stat: string | null;
  kickoff: string;
};

export type GradeContext = {
  event: MatchEvent | null;
  detail: Pick<MatchDetail, "halftime" | "lineups" | "hasPlayerStats"> | null;
  now: number;
};

export type Grade = { status: "won" | "lost" | "void"; note: string } | null;

/** Po tylu godzinach od zakończenia meczu typ bez danych do rozliczenia dostaje zwrot. */
export const NO_DATA_VOID_HOURS = 72;

/** Wynik po 90 minutach (bez dogrywki i karnych). */
export function regulationScore(e: MatchEvent): { home: number; away: number } | null {
  if (e.home.score === null || e.away.score === null) return null;
  const extra = /AET|PEN|EXTRA|SHOOTOUT/i.test(e.statusName) || e.goals.some((g) => minuteBase(g.minute) > 90);
  if (!extra) return { home: e.home.score, away: e.away.score };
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

  switch (sel.market) {
    case "1X2": {
      const r = reg.home > reg.away ? "1" : reg.home < reg.away ? "2" : "X";
      return { status: r === sel.pick ? "won" : "lost", note: `Wynik ${scoreTxt}` };
    }
    case "HT_1X2": {
      const ht = ctx.detail?.halftime;
      if (!ht) return noData("brak wyniku do przerwy");
      const r = ht.home > ht.away ? "1" : ht.home < ht.away ? "2" : "X";
      return { status: r === sel.pick ? "won" : "lost", note: `Do przerwy ${ht.home}:${ht.away}` };
    }
    case "OU": {
      const total = reg.home + reg.away;
      const line = Number(sel.line);
      if (!Number.isFinite(line)) return { status: "void", note: "Brak linii" };
      if (total === line) return { status: "void", note: `Goli: ${total} – równo z linią, zwrot` };
      const over = total > line;
      return { status: (sel.pick === "O") === over ? "won" : "lost", note: `Goli: ${total}` };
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
      return { status: v >= need ? "won" : "lost", note: `${player.name}: ${v}` };
    }
  }
  return { status: "void", note: "Nieobsługiwany rodzaj zakładu" };
}
