import "server-only";
import { findEvent, parseDetail, summary } from "./espn";
import { gradeSelection, type GradeInput } from "./grading";
import { notifySettled } from "./notify";
import { supabaseAdmin } from "./supabase/admin";
import type { MatchDetail } from "./types";

/* eslint-disable @typescript-eslint/no-explicit-any */

type PendingRow = GradeInput & { id: string; bet_id: string; event_id: string; league: string };

const TEAM_ONLY = new Set(["1X2", "OU", "BTTS", "DC", "DNB", "CS", "HANDICAP", "BTTS_OR_O25", "FIRST_TEAM", "TEAM_OU"]);

type Graded = Map<string, { id: string; status: string; note: string }[]>;
async function gradeRows(rows: PendingRow[], errors: string[]): Promise<Graded> {
  const byEvent = new Map<string, PendingRow[]>();
  for (const r of rows) {
    if (!byEvent.has(r.event_id)) byEvent.set(r.event_id, []);
    byEvent.get(r.event_id)!.push(r);
  }

  const results = new Map<string, { id: string; status: string; note: string }[]>();
  for (const [eventId, list] of byEvent) {
    const first = list[0];
    try {
      const event = await findEvent(first.league, eventId, first.kickoff);
      let detail: MatchDetail | null = null;
      if (event?.completed && list.some((s) => !TEAM_ONLY.has(s.market))) {
        const raw = await summary(first.league, eventId);
        detail = parseDetail(raw, event);
      }
      for (const s of list) {
        const g = gradeSelection({ ...s, line: s.line === null ? null : Number(s.line) }, { event, detail, now: Date.now() });
        if (!g) continue;
        if (!results.has(s.bet_id)) results.set(s.bet_id, []);
        results.get(s.bet_id)!.push({ id: s.id, status: g.status, note: g.note });
      }
    } catch (err: any) {
      errors.push(`Mecz ${eventId}: ${err.message ?? err}`);
    }
  }
  return results;
}

export type SettleReport = { checked: number; graded: number; bets: Record<string, number>; errors: string[] };

/**
 * Rozlicza oczekujące typy. Typ jest rozliczany WYŁĄCZNIE, gdy ESPN potwierdza zakończenie meczu
 * (status "completed"), a dla rynków zawodników – gdy są dostępne składy i statystyki.
 */
export async function settlePending(opts: { userId?: string } = {}): Promise<SettleReport> {
  const db = supabaseAdmin();
  const report: SettleReport = { checked: 0, graded: 0, bets: {}, errors: [] };
  // mecz trwa ok. 2 h – wcześniej nie ma czego sprawdzać
  const cutoff = new Date(Date.now() - 105 * 60_000).toISOString();

  let q = db
    .from("bet_selections")
    .select("id, bet_id, event_id, league, kickoff, market, market_key, pick, line, player_id, stat, bets!inner(status)")
    .eq("status", "pending")
    .eq("bets.status", "pending")
    .lte("kickoff", cutoff)
    .limit(500);
  if (opts.userId) q = q.eq("user_id", opts.userId);
  const { data, error } = await q;
  if (error) {
    report.errors.push(error.message);
    return report;
  }
  const rows = (data ?? []) as unknown as PendingRow[];
  report.checked = rows.length;
  const results = await gradeRows(rows, report.errors);
  report.graded = [...results.values()].reduce((a, r) => a + r.length, 0);

  const done: string[] = [];
  for (const [betId, res] of results) {
    const { data: status, error: e2 } = await db.rpc("settle_selections" as never, { p_bet: betId, p_results: res } as never);
    if (e2) report.errors.push(`Kupon ${betId}: ${e2.message}`);
    else {
      report.bets[String(status)] = (report.bets[String(status)] ?? 0) + 1;
      if (status === "won" || status === "lost" || status === "void") done.push(betId);
    }
  }
  await notifySettled(done).catch(() => null);
  return report;
}

/** Dopisuje wyniki typów na kuponach zamkniętych przed końcem (np. po pierwszym pudle). Monet to nie zmienia. */
export async function finishClosedLegs(): Promise<void> {
  const db = supabaseAdmin() as any;
  const { data } = await db.from("bet_selections")
    .select("id, bet_id, event_id, league, kickoff, market, market_key, pick, line, player_id, stat, bets!inner(status)")
    .eq("status", "pending").in("bets.status", ["lost", "cashed"])
    .lte("kickoff", new Date(Date.now() - 105 * 60_000).toISOString()).gte("kickoff", new Date(Date.now() - 5 * 86400_000).toISOString()).limit(200);
  const graded = await gradeRows((data ?? []) as PendingRow[], []);
  for (const [bet, res] of graded) await db.rpc("finish_legs", { p_bet: bet, p_results: res });
}
