import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeEvent, parseMainOdds } from "../src/lib/espn";
import { gradeSelection, regulationScore } from "../src/lib/grading";
import { marketsFromMain, marketsFromProps } from "../src/lib/markets";
import { americanToDecimal, dayKeyFromIso, minuteBase, teamSimilarity } from "../src/lib/util";
import type { MatchDetail, MatchEvent } from "../src/lib/types";

/* Struktura jak w prawdziwej odpowiedzi ESPN (scoreboard, 20.12.2026, mecz w trakcie). */
const liveRaw = {
  id: "401878739",
  date: "2026-12-20T14:00Z",
  competitions: [{
    status: { displayClock: "65'", type: { name: "STATUS_SECOND_HALF", state: "in", completed: false, shortDetail: "65'" } },
    competitors: [
      { homeAway: "home", score: "2", form: "DWDDD", team: { id: "331", displayName: "Brighton & Hove Albion", shortDisplayName: "Brighton", abbreviation: "BHA", logo: "https://a.espncdn.com/i/teamlogos/soccer/500/331.png" } },
      { homeAway: "away", score: "0", team: { id: "373", displayName: "Ipswich Town", shortDisplayName: "Ipswich", abbreviation: "IPS" } },
    ],
    details: [
      { type: { text: "Yellow Card" }, clock: { displayValue: "7'" }, team: { id: "373" }, scoringPlay: false, yellowCard: true, redCard: false, athletesInvolved: [{ id: "291174", displayName: "Jacob Greaves" }] },
      { type: { text: "Goal" }, clock: { displayValue: "36'" }, team: { id: "331" }, scoringPlay: true, ownGoal: false, penaltyKick: false, shootout: false, athletesInvolved: [{ id: "192278", displayName: "Diego Gómez" }] },
      { type: { text: "Goal" }, clock: { displayValue: "59'" }, team: { id: "331" }, scoringPlay: true, ownGoal: false, penaltyKick: false, shootout: false, athletesInvolved: [{ id: "192278", displayName: "Diego Gómez" }] },
    ],
    odds: [{
      overUnder: 3.5,
      provider: { id: "100", name: "DraftKings", displayName: "DraftKings" },
      drawOdds: { moneyLine: 500 },
      total: { over: { close: { line: "o3.5", odds: "+130" }, current: { line: "o2.5", odds: "-216" } }, under: { close: { line: "u3.5", odds: "-160" }, current: { line: "u2.5", odds: "+178" } } },
      moneyline: { home: { open: { odds: "-275" }, close: { odds: "-360" }, current: { odds: "OFF" } }, away: { close: { odds: "+900" }, current: { odds: "+20000" } }, draw: { close: { odds: "+500" }, current: { odds: "+4000" } } },
    }],
  }],
};

/* Mecz przed rozpoczęciem (struktura z 21.12.2026, Chelsea – Aston Villa). */
const preRaw = {
  id: "401879202",
  date: "2026-12-21T20:00Z",
  competitions: [{
    status: { type: { name: "STATUS_SCHEDULED", state: "pre", completed: false, shortDetail: "Scheduled" } },
    competitors: [
      { homeAway: "home", score: "0", team: { id: "363", displayName: "Chelsea" }, records: [{ summary: "7-2-6" }] },
      { homeAway: "away", score: "0", team: { id: "362", displayName: "Aston Villa" } },
    ],
    details: [],
    odds: [{
      overUnder: 3.5,
      provider: { name: "DraftKings", displayName: "DraftKings" },
      drawOdds: { moneyLine: 290 },
      total: { over: { open: { line: "o3.5", odds: "+130" }, close: { line: "o3.5", odds: "+130" } }, under: { open: { line: "u3.5", odds: "-180" }, close: { line: "u3.5", odds: "-160" } } },
      moneyline: { home: { open: { odds: "-105" }, close: { odds: "+105" } }, away: { open: { odds: "+250" }, close: { odds: "+230" } }, draw: { open: { odds: "+275" }, close: { odds: "+290" } } },
    }],
  }],
};

test("kursy amerykańskie -> dziesiętne", () => {
  assert.equal(americanToDecimal("+105"), 2.05);
  assert.equal(americanToDecimal(-160), 1.63);
  assert.equal(americanToDecimal("OFF"), null);
  assert.equal(americanToDecimal("EVEN"), 2);
  assert.equal(americanToDecimal(undefined), null);
});

test("mecz przed startem: kursy DraftKings 1X2 i linia goli", () => {
  const e = normalizeEvent(preRaw, "eng.1");
  assert.equal(e.state, "pre");
  assert.equal(e.day, "20261221");
  assert.deepEqual(e.odds, { source: "DraftKings (ESPN)", home: 2.05, draw: 3.9, away: 3.3, total: { line: 3.5, over: 2.3, under: 1.63 } });
  const m = marketsFromMain(e, e.odds);
  assert.equal(m[0].key, "1X2");
  assert.equal(m[1].key, "OU:3.5");
});

test("mecz na żywo: wynik, gole, kartki; zawieszony kurs = brak", () => {
  const e = normalizeEvent(liveRaw, "eng.1");
  assert.equal(e.state, "in");
  assert.equal(e.home.score, 2);
  assert.equal(e.goals.length, 2);
  assert.equal(e.goals[0].playerId, "192278");
  assert.equal(e.cards.length, 1);
  const o = parseMainOdds(liveRaw.competitions[0]);
  assert.equal(o?.home, null); // "OFF" – zawieszony
  assert.equal(o?.total?.line, 2.5);
});

test("minuty i dni", () => {
  assert.equal(minuteBase("90'+3'"), 90);
  assert.equal(minuteBase("105'"), 105);
  assert.equal(dayKeyFromIso("2026-12-22T00:30Z"), "20261221");
});

test("dopasowanie nazw drużyn (Ekstraklasa)", () => {
  assert.ok(teamSimilarity("Legia Warsaw", "Legia Warszawa") >= 0.5);
  assert.ok(teamSimilarity("Lech Poznan", "Lech Poznań") >= 0.99);
  assert.ok(teamSimilarity("Raków Częstochowa", "Rakow Czestochowa") >= 0.99);
  assert.ok(teamSimilarity("Legia Warsaw", "Lech Poznan") < 0.5);
});

/* ---------------- Rozliczanie ---------------- */

function finished(home: number, away: number, goals: MatchEvent["goals"], statusName = "STATUS_FULL_TIME"): MatchEvent {
  const e = normalizeEvent(preRaw, "eng.1");
  return { ...e, state: "post", completed: true, statusName, statusDetail: "FT", home: { ...e.home, score: home }, away: { ...e.away, score: away }, goals, date: "2026-12-21T20:00Z" };
}
const g = (minute: string, teamId: string, playerId: string, extra: Partial<MatchEvent["goals"][number]> = {}) => ({ minute, teamId, playerId, player: `P${playerId}`, ownGoal: false, penalty: false, ...extra });
const detail = (players: { id: string; played: boolean; stats?: Record<string, number> }[], halftime = { home: 1, away: 0 }): Pick<MatchDetail, "halftime" | "lineups" | "hasPlayerStats"> => ({
  halftime,
  hasPlayerStats: true,
  lineups: [{ teamId: "363", formation: "4-3-3", players: players.map((p) => ({ id: p.id, name: `P${p.id}`, teamId: "363", starter: p.played, subbedIn: false, played: p.played, position: "F", stats: p.stats ?? {} })) }],
});
const now = Date.parse("2026-12-22T10:00Z");
const sel = (market: string, pick: string, extra: Partial<{ line: number; player_id: string; stat: string }> = {}) => ({
  market, pick, line: extra.line ?? null, player_id: extra.player_id ?? null, stat: extra.stat ?? null, kickoff: "2026-12-21T20:00Z",
});

test("nie rozlicza, dopóki mecz trwa", () => {
  const e = normalizeEvent(liveRaw, "eng.1");
  assert.equal(gradeSelection(sel("1X2", "1"), { event: e, detail: null, now }), null);
});

test("1X2, gole, obie strzelą, połowa", () => {
  const e = finished(2, 1, [g("12'", "363", "9"), g("50'", "362", "11"), g("80'", "363", "9")]);
  const ctx = { event: e, detail: detail([{ id: "9", played: true }]), now };
  assert.equal(gradeSelection(sel("1X2", "1"), ctx)?.status, "won");
  assert.equal(gradeSelection(sel("1X2", "X"), ctx)?.status, "lost");
  assert.equal(gradeSelection(sel("OU", "O", { line: 2.5 }), ctx)?.status, "won");
  assert.equal(gradeSelection(sel("OU", "U", { line: 3 }), ctx)?.status, "void"); // 3 gole przy linii 3 = zwrot
  assert.equal(gradeSelection(sel("BTTS", "Y"), ctx)?.status, "won");
  assert.equal(gradeSelection(sel("HT_1X2", "1"), ctx)?.status, "won");
});

test("dogrywka: 1X2 rozlicza wynik po 90 minutach", () => {
  const e = finished(2, 1, [g("30'", "363", "9"), g("88'", "362", "11"), g("105'", "363", "9")], "STATUS_FINAL_AET");
  assert.deepEqual(regulationScore(e), { home: 1, away: 1 });
  assert.equal(gradeSelection(sel("1X2", "X"), { event: e, detail: null, now })?.status, "won");
});

test("strzelcy: gol, pierwszy, ostatni, 2+, samobój się nie liczy, brak gry = zwrot", () => {
  const e = finished(2, 1, [g("5'", "362", "77", { ownGoal: true }), g("20'", "363", "9"), g("70'", "363", "9")]);
  const ctx = { event: e, detail: detail([{ id: "9", played: true }, { id: "10", played: true }, { id: "12", played: false }]), now };
  assert.equal(gradeSelection(sel("ANY_GOAL", "9", { player_id: "9" }), ctx)?.status, "won");
  assert.equal(gradeSelection(sel("ANY_GOAL", "10", { player_id: "10" }), ctx)?.status, "lost");
  assert.equal(gradeSelection(sel("FIRST_GOAL", "9", { player_id: "9" }), ctx)?.status, "won");
  assert.equal(gradeSelection(sel("LAST_GOAL", "9", { player_id: "9" }), ctx)?.status, "won");
  assert.equal(gradeSelection(sel("GOAL_2PLUS", "9", { player_id: "9" }), ctx)?.status, "won");
  assert.equal(gradeSelection(sel("ANY_GOAL", "12", { player_id: "12" }), ctx)?.status, "void");
  assert.equal(gradeSelection(sel("FIRST_GOAL", "NONE"), ctx)?.status, "lost");
});

test("asysty i statystyki zawodnika ze składu meczowego", () => {
  const e = finished(1, 0, [g("20'", "363", "9")]);
  const ctx = { event: e, detail: detail([{ id: "10", played: true, stats: { goalAssists: 1, shotsOnTarget: 2 } }]), now };
  assert.equal(gradeSelection(sel("PLAYER_STAT", "10:1", { player_id: "10", line: 1, stat: "goalAssists" }), ctx)?.status, "won");
  assert.equal(gradeSelection(sel("PLAYER_STAT", "10:3", { player_id: "10", line: 3, stat: "shotsOnTarget" }), ctx)?.status, "lost");
});

test("brak składów: czeka, a po 72 h zwrot", () => {
  const e = finished(1, 0, [g("20'", "363", "9")]);
  assert.equal(gradeSelection(sel("ANY_GOAL", "9", { player_id: "9" }), { event: e, detail: null, now }), null);
  const later = Date.parse("2026-12-26T10:00Z");
  assert.equal(gradeSelection(sel("ANY_GOAL", "9", { player_id: "9" }), { event: e, detail: null, now: later })?.status, "void");
});

test("mecz przełożony = zwrot", () => {
  const e = { ...normalizeEvent(preRaw, "eng.1"), state: "void" as const, statusName: "STATUS_POSTPONED" };
  assert.equal(gradeSelection(sel("1X2", "1"), { event: e, detail: null, now })?.status, "void");
});

test("rynki z propBets DraftKings (struktura z prawdziwego API)", () => {
  const e = normalizeEvent(preRaw, "eng.1");
  const names = new Map([
    ["308524", { name: "Nicolas Jackson", teamId: "362", position: "F" }],
    ["265653", { name: "Morgan Rogers", teamId: "363", position: "M" }],
  ]);
  const props = [
    { type: "First Goalscorer", athleteId: "308524", teamId: null, odds: 6, target: null },
    { type: "First Goalscorer", athleteId: null, teamId: null, odds: 19, target: null },
    { type: "Anytime Goalscorer", athleteId: "265653", teamId: null, odds: 2.5, target: null },
    { type: "Assists Milestones", athleteId: "265653", teamId: null, odds: 5.25, target: 1 },
    { type: "Both Teams To Score", athleteId: null, teamId: null, odds: 1.45, target: null },
    { type: "Both Teams To Score", athleteId: null, teamId: null, odds: 2.7, target: null },
    { type: "1st Half Moneyline", athleteId: null, teamId: "362", odds: 3.6, target: null },
    { type: "1st Half Moneyline", athleteId: null, teamId: "363", odds: 2.45, target: null },
    { type: "1st Half Moneyline", athleteId: null, teamId: null, odds: 2.35, target: null },
    { type: "Tackles Milestones", athleteId: "265653", teamId: null, odds: 1.9, target: 2 },
  ];
  const m = marketsFromProps(e, props, names);
  const keys = m.map((x) => x.key).sort();
  assert.deepEqual(keys, ["ANY_GOAL", "BTTS", "FIRST_GOAL", "HT_1X2", "PLAYER_STAT:goalAssists"]);
  const fg = m.find((x) => x.key === "FIRST_GOAL")!;
  assert.equal(fg.outcomes.at(-1)?.pick, "NONE");
  const ht = m.find((x) => x.key === "HT_1X2")!;
  assert.deepEqual(ht.outcomes.map((o) => o.odds), [2.45, 2.35, 3.6]);
  const ast = m.find((x) => x.key === "PLAYER_STAT:goalAssists")!;
  assert.equal(ast.outcomes[0].pick, "265653:1");
  assert.equal(ast.outcomes[0].teamSide, "home");
});

import { normalizeSupabaseUrl } from "../src/lib/supabase/env";
test("adres Supabase jest porządkowany", () => {
  assert.equal(normalizeSupabaseUrl("https://abcd.supabase.co/rest/v1/"), "https://abcd.supabase.co");
  assert.equal(normalizeSupabaseUrl(" https://abcd.supabase.co/ "), "https://abcd.supabase.co");
  assert.equal(normalizeSupabaseUrl("https://supabase.com/dashboard/project/abcd/settings/api"), "https://abcd.supabase.co");
  assert.equal(normalizeSupabaseUrl("abcd.supabase.co"), "https://abcd.supabase.co");
});
