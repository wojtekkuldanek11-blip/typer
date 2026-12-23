import "server-only";
import { priceSlip } from "./bets";
import type { BetRow } from "./db-types";
import { eventsForDays, findEvent, leaders, standings } from "./espn";
import { fmtMoney } from "./format";
import { regulationScore, NO_DATA_VOID_HOURS } from "./grading";
import { DEFAULT_LEAGUES, LEAGUE_BY_ID } from "./leagues";
import { normBet } from "./norm";
import { monthKey, pickMatchOfDay, poolPoints, poolState, prevMonth, SEASON_START, seasonLine, tipPoints, type Named, type PoolResult, type SeasonTip, type TipResult } from "./play-logic";
import { pickName, type ChatMsg, type DuelView, type MatchRef, type Person, type PoolView, type RoundView, type SeasonData, type SeasonRow, type SharedView, type Social, type TyperData } from "./play-types";
import { notify } from "./push";
import { sanitizeSettings, type UserSettings } from "./settings";
import { selectionSlots } from "./slots";
import { supabaseAdmin } from "./supabase/admin";
import type { MatchEvent } from "./types";
import { dayKeyFromIso, dayRange } from "./util";

/* eslint-disable @typescript-eslint/no-explicit-any */
const db = () => supabaseAdmin() as any;

/** Błąd do pokazania użytkownikowi. */
export class PlayError extends Error {}
const must = <T>(r: { data: T; error: any }): T => {
  if (r.error) throw new PlayError(/does not exist|schema cache|Could not find/.test(r.error.message) ? "Baza nie ma jeszcze nowych funkcji. Uruchom plik baza.sql w Supabase." : r.error.message);
  return r.data;
};

const warsawDay = (t: number | string) => new Date(t).toLocaleDateString("sv-SE", { timeZone: "Europe/Warsaw" });
const today = () => dayKeyFromIso(new Date().toISOString());
const ref = (e: MatchEvent): MatchRef => ({ event_id: e.id, league: e.league, league_name: e.leagueName, home: e.home.name, away: e.away.name, home_logo: e.home.logo, away_logo: e.away.logo, kickoff: e.date });

async function people(groupId: string, me: string) {
  const rows = must<any[]>(await db().from("group_members").select("user_id, joined_at, profiles(nick, avatar)").eq("group_id", groupId));
  const map = new Map<string, Person>(rows.map((m) => [m.user_id, { userId: m.user_id, nick: m.profiles?.nick || "gracz", avatar: m.profiles?.avatar ?? null, me: m.user_id === me }]));
  const of = (id: string): Person => map.get(id) ?? { userId: id, nick: "były członek", avatar: null, me: id === me };
  return { map, of, ids: [...map.keys()] };
}

/* ---------------- Sezon miesięczny ---------------- */

async function monthBets(ids: string[], month: string): Promise<BetRow[]> {
  const from = `${prevMonth(month)}-28T00:00:00Z`;
  const [y, m] = month.split("-").map(Number);
  const to = new Date(Date.UTC(y, m, 2)).toISOString();
  const out: BetRow[] = [];
  // Supabase zwraca najwyżej 1000 wierszy naraz
  for (let i = 0; i < 10; i++) {
    const rows = must<any[]>(await db().from("bets").select("id, user_id, kind, stake, status, payout, placed_at, settled_at").in("user_id", ids).gte("placed_at", from).lt("placed_at", to).order("placed_at").order("id").range(i * 1000, i * 1000 + 999));
    out.push(...rows.map(normBet));
    if (rows.length < 1000) break;
  }
  return out.filter((b) => monthKey(b.placed_at) === month);
}

async function seasonRows(ids: string[], of: (id: string) => Person, month: string) {
  const [bets, resets] = await Promise.all([
    monthBets(ids, month),
    db().from("transactions").select("user_id, created_at").eq("type", "reset").in("user_id", ids).gte("created_at", `${prevMonth(month)}-28T00:00:00Z`).then((r: any) => must<any[]>(r)),
  ]);
  const reset = new Set(resets.filter((t: any) => monthKey(t.created_at) === month).map((t: any) => t.user_id));
  const rows: SeasonRow[] = ids.map((id) => ({ ...of(id), ...seasonLine(bets.filter((b) => b.user_id === id), month), reset: reset.has(id) }));
  // wyzerowane konto kasuje kupony, więc nie może wygrać miesiąca; kto nie grał, jest niżej od tych, którzy grali
  const group = (r: SeasonRow) => (r.reset ? 2 : r.counted ? 0 : 1);
  return rows.sort((a, b) => group(a) - group(b) || b.balance - a.balance || a.nick.localeCompare(b.nick));
}

/** Zamyka poprzedni miesiąc, gdy wszystkie kupony z niego są rozliczone. */
async function closeSeason(groupId: string, createdAt: string) {
  const month = prevMonth(monthKey(Date.now()));
  if (monthKey(createdAt) > month) return;
  const { data } = await db().from("season_months").select("month").eq("group_id", groupId).eq("month", month).maybeSingle();
  if (data) return;
  const { ids, of } = await people(groupId, "");
  const rows = await seasonRows(ids, of, month);
  if (rows.some((r) => r.pending)) return;
  const results = rows.filter((r) => r.counted && !r.reset).map((r, i, all) => ({ userId: r.userId, nick: r.nick, balance: r.balance, place: all.findIndex((x) => x.balance === r.balance) + 1 }));
  const saved = must<any[]>(await db().from("season_months").upsert({ group_id: groupId, month, results }, { onConflict: "group_id,month", ignoreDuplicates: true }).select("month"));
  if (saved?.length && results.length) {
    await notify(ids, "challenges", { title: `🏆 Mistrz miesiąca: ${results.filter((r) => r.place === 1).map((r) => r.nick).join(", ")}`, body: `Saldo sezonu ${fmtMoney(results[0].balance)}. Nowy sezon już trwa, wszyscy znów mają po ${fmtMoney(SEASON_START)}.`, url: `/grupy/${groupId}`, tag: `season-${groupId}` }).catch(() => 0);
  }
}

export async function seasonData(groupId: string, me: string): Promise<SeasonData> {
  const { data: g } = await db().from("groups").select("created_at").eq("id", groupId).single();
  await closeSeason(groupId, g.created_at).catch(() => null);
  const { ids, of } = await people(groupId, me);
  const month = monthKey(Date.now());
  const [rows, history] = await Promise.all([seasonRows(ids, of, month), db().from("season_months").select("month, results").eq("group_id", groupId).order("month", { ascending: false }).limit(24).then((r: any) => must<any[]>(r))]);
  return { month, start: SEASON_START, rows, history: history.filter((h: any) => h.results.length).map((h: any) => ({ month: h.month, rows: h.results })) };
}

/* ---------------- Typer i mecz dnia ---------------- */

const upcoming = async (leagues: string[], from: number, to: number, minMinutes: number) =>
  (await eventsForDays(leagues, dayRange(from, to), today())).events.filter((e) => e.state === "pre" && Date.parse(e.date) > Date.now() + minMinutes * 60_000);

async function ensureMatchOfDay(groupId: string) {
  const day = warsawDay(Date.now());
  const { data } = await db().from("tip_rounds").select("id").eq("group_id", groupId).eq("kind", "day").eq("day", day).maybeSingle();
  if (data) return;
  const best = pickMatchOfDay((await upcoming(DEFAULT_LEAGUES, -1, 1, 15)).filter((e) => warsawDay(e.date) === day));
  if (!best) return;
  await db().from("tip_rounds").upsert({ group_id: groupId, kind: "day", day, title: "Mecz dnia", matches: [ref(best)] }, { onConflict: "group_id,kind,day", ignoreDuplicates: true });
}

export async function createRound(groupId: string, me: string, league: string) {
  const mix = league === "mix";
  if (!mix && !LEAGUE_BY_ID[league]) throw new PlayError("Nieznana liga");
  const { count } = await db().from("tip_rounds").select("id", { count: "exact", head: true }).eq("group_id", groupId).eq("kind", "round").eq("done", false);
  if ((count ?? 0) >= 5) throw new PlayError("Najpierw niech skończy się któraś z trwających kolejek (najwyżej 5 naraz).");
  let list = await upcoming(mix ? DEFAULT_LEAGUES : [league], 0, mix ? 7 : 21, 30);
  if (mix) {
    const best: MatchEvent[] = [];
    let rest = [...list];
    while (best.length < 10 && rest.length) { const x = pickMatchOfDay(rest)!; best.push(x); rest = rest.filter((e) => e !== x); }
    list = best;
  }
  const matches = list.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 10).map(ref);
  if (matches.length < 3) throw new PlayError("W tych rozgrywkach nie ma teraz co najmniej 3 zaplanowanych meczów. Wybierz inną ligę.");
  const title = mix ? "Hity tygodnia" : LEAGUE_BY_ID[league].name;
  const { data: same } = await db().from("tip_rounds").select("matches").eq("group_id", groupId).eq("kind", "round").eq("done", false);
  if ((same ?? []).some((r: any) => r.matches.map((m: any) => m.event_id).sort().join() === matches.map((m) => m.event_id).sort().join())) throw new PlayError("Taka kolejka już trwa. Wpisz typy poniżej.");
  must(await db().from("tip_rounds").insert({ group_id: groupId, kind: "round", title, matches, created_by: me }));
  const { of, ids } = await people(groupId, me);
  await notify(ids.filter((x) => x !== me), "challenges", { title: `🎯 Nowa kolejka: ${title}`, body: `${of(me).nick} czeka na Twoje typy. Meczów: ${matches.length}.`, url: `/grupy/${groupId}?tab=typer`, tag: `round-${groupId}` }).catch(() => 0);
}

export async function saveTips(groupId: string, me: string, roundId: string, tips: { event_id: string; h: number; a: number }[]) {
  const r = must<any>(await db().from("tip_rounds").select("matches").eq("id", roundId).eq("group_id", groupId).maybeSingle());
  if (!r) throw new PlayError("Nie ma takiej kolejki");
  const kick = new Map<string, number>(r.matches.map((m: MatchRef) => [m.event_id, Date.parse(m.kickoff)]));
  const ok = tips.filter((t) => (kick.get(t.event_id) ?? 0) > Date.now());
  if (!ok.length) throw new PlayError("Te mecze już się rozpoczęły, typów nie można zmienić.");
  must(await db().from("tips").upsert(ok.map((t) => ({ round_id: roundId, user_id: me, event_id: t.event_id, home: t.h, away: t.a, updated_at: new Date().toISOString() })), { onConflict: "round_id,user_id,event_id" }));
  return ok.length;
}

export async function typerData(groupId: string, me: string): Promise<TyperData> {
  await ensureMatchOfDay(groupId).catch(() => null);
  const { of, ids } = await people(groupId, me);
  const rounds = must<any[]>(await db().from("tip_rounds").select("*, tips(*)").eq("group_id", groupId).order("created_at", { ascending: false }).limit(60));
  const total = new Map(ids.map((id) => [id, { ...of(id), points: 0, exact: 0, hits: 0, tips: 0 }]));
  const views: RoundView[] = rounds.map((r) => {
    const sum = new Map<string, number>();
    const matches = (r.matches as MatchRef[]).map((m) => {
      const locked = Date.parse(m.kickoff) <= Date.now();
      const result: TipResult | null = r.results?.[m.event_id] ?? null;
      const own = r.tips.filter((t: any) => t.event_id === m.event_id);
      const scored = own.map((t: any) => ({ ...of(t.user_id), h: t.home, a: t.away, points: tipPoints({ h: t.home, a: t.away }, result ?? undefined) }));
      for (const t of scored) {
        if (t.points === null) continue;
        sum.set(t.userId, (sum.get(t.userId) ?? 0) + t.points);
        const x = total.get(t.userId);
        if (x) { x.points += t.points; x.tips++; if (t.points === 3) x.exact++; if (t.points) x.hits++; }
      }
      const mine = own.find((t: any) => t.user_id === me);
      return { ...m, locked, result, mine: mine ? { h: mine.home, a: mine.away } : null, given: own.length, tips: locked ? scored.sort((a: any, b: any) => (b.points ?? 0) - (a.points ?? 0)) : [] };
    });
    const who = [...new Set<string>(r.tips.map((t: any) => t.user_id))];
    return { id: r.id, kind: r.kind, title: r.title, day: r.day, done: r.done, matches, table: who.map((id) => ({ ...of(id), points: sum.get(id) ?? 0 })).sort((a, b) => b.points - a.points) };
  });
  return { rounds: views, ranking: [...total.values()].filter((x) => x.tips).sort((a, b) => b.points - a.points || b.exact - a.exact || a.nick.localeCompare(b.nick)), members: ids.length };
}

/** Wynik po 90 minutach: gotowy, jeszcze nieznany (null) albo mecz się nie odbył ("void"). */
async function finalScore(m: MatchRef): Promise<{ h: number; a: number } | "void" | null> {
  const old = Date.now() - Date.parse(m.kickoff) > NO_DATA_VOID_HOURS * 3600_000;
  const e = await findEvent(m.league, m.event_id, m.kickoff).catch(() => undefined);
  if (e === undefined) return null; // błąd źródła to nie brak meczu
  if (!e) return old ? "void" : null;
  if (e.state === "void") return "void";
  if (!e.completed) return old ? "void" : null;
  const s = regulationScore(e);
  return s ? { h: s.home, a: s.away } : old ? "void" : null;
}
const played = (m: MatchRef) => Date.parse(m.kickoff) < Date.now() - 105 * 60_000;

async function settleRounds() {
  const rounds = must<any[]>(await db().from("tip_rounds").select("id, group_id, kind, title, matches, results").eq("done", false).limit(200));
  const memo = new Map<string, ReturnType<typeof finalScore>>();
  await Promise.all(rounds.map(async (r) => {
    const results: Record<string, TipResult> = { ...r.results };
    let changed = false;
    for (const m of r.matches as MatchRef[]) {
      if (results[m.event_id] || !played(m)) continue;
      if (!memo.has(m.event_id)) memo.set(m.event_id, finalScore(m));
      const s = await memo.get(m.event_id)!;
      if (!s) continue;
      results[m.event_id] = s === "void" ? { void: true } : s;
      changed = true;
    }
    if (!changed) return;
    const done = r.matches.every((m: MatchRef) => results[m.event_id]);
    const upd = must<any[]>(await db().from("tip_rounds").update({ results, done }).eq("id", r.id).eq("done", false).select("id"));
    if (!done || !upd?.length) return;
    const { of } = await people(r.group_id, "");
    const tips = must<any[]>(await db().from("tips").select("*").eq("round_id", r.id));
    const pts = new Map<string, number>();
    for (const t of tips) pts.set(t.user_id, (pts.get(t.user_id) ?? 0) + (tipPoints({ h: t.home, a: t.away }, results[t.event_id]) ?? 0));
    const best = Math.max(0, ...pts.values());
    if (!pts.size) return;
    const win = [...pts].filter(([, p]) => p === best && best > 0).map(([id]) => of(id).nick);
    await notify([...pts.keys()], "challenges", { title: r.kind === "day" ? "🎯 Mecz dnia rozstrzygnięty" : `🎯 Koniec kolejki: ${r.title}`, body: win.length ? `Najlepiej: ${win.join(", ")} (${best} pkt).` : "Tym razem nikt nie trafił.", url: `/grupy/${r.group_id}?tab=typer`, tag: `round-${r.id}` }).catch(() => 0);
  }));
}

/* ---------------- Pojedynki ---------------- */

export async function duelsData(groupId: string, me: string): Promise<{ duels: DuelView[]; members: Person[] }> {
  const { of, map } = await people(groupId, me);
  const rows = must<any[]>(await db().from("duels").select("*").eq("group_id", groupId).order("created_at", { ascending: false }).limit(60));
  return {
    members: [...map.values()],
    duels: rows.map((d) => ({ id: d.id, match: d.match, stake: Number(d.stake), a: of(d.challenger), b: of(d.opponent), pickA: d.pick_a, pickB: d.pick_b, status: d.status === "waiting" && Date.parse(d.kickoff) <= Date.now() ? "expired" : d.status, winner: d.winner, note: d.result_note })),
  };
}

export async function duelCreate(groupId: string, me: string, b: { opponent: string; league: string; eventId: string; pick: string; stake: number }) {
  const e = await findEvent(b.league, b.eventId, undefined, true);
  if (!e || e.state !== "pre" || Date.parse(e.date) <= Date.now()) throw new PlayError("Ten mecz już się rozpoczął albo go nie ma. Wybierz inny.");
  must(await db().rpc("duel_create", { p_user: me, p_group: groupId, p_opponent: b.opponent, p_match: ref(e), p_pick: b.pick, p_stake: Math.round(b.stake * 100) / 100 }));
  const { of } = await people(groupId, me);
  await notify([b.opponent], "challenges", { title: `⚔️ ${of(me).nick} wyzywa Cię na pojedynek!`, body: `${e.home.short} – ${e.away.short}, stawia na: ${pickName(b.pick, { home: e.home.name, away: e.away.name })}. Pula ${fmtMoney(b.stake * 2)}.`, url: `/grupy/${groupId}?tab=pojedynki`, tag: "duel" }).catch(() => 0);
}

async function duelOf(groupId: string, id: string) {
  const d = must<any>(await db().from("duels").select("*").eq("id", id).eq("group_id", groupId).maybeSingle());
  if (!d) throw new PlayError("Nie ma takiego pojedynku");
  return d;
}
export async function duelAnswer(groupId: string, me: string, id: string, pick: string | null) {
  const d = await duelOf(groupId, id);
  const { of } = await people(groupId, me);
  if (pick) must(await db().rpc("duel_accept", { p_user: me, p_duel: id, p_pick: pick }));
  else must(await db().rpc("duel_close", { p_user: me, p_duel: id }));
  if (me !== d.challenger) await notify([d.challenger], "challenges", { title: pick ? `⚔️ ${of(me).nick} przyjmuje pojedynek` : `${of(me).nick} odrzuca pojedynek`, body: `${d.match.home} – ${d.match.away}. ${pick ? `Stawia na: ${pickName(pick, d.match)}.` : "Stawka wróciła na Twoje konto."}`, url: `/grupy/${groupId}?tab=pojedynki`, tag: "duel" }).catch(() => 0);
}

async function settleDuels() {
  const now = new Date().toISOString();
  const rows = must<any[]>(await db().from("duels").select("*").in("status", ["waiting", "accepted"]).lte("kickoff", now).limit(200));
  await Promise.all(rows.map(async (d) => {
    if (d.status === "waiting") { await db().rpc("duel_close", { p_user: null, p_duel: d.id }); return; }
    if (!played(d.match)) return;
    const s = await finalScore(d.match);
    if (!s) return;
    const res = s === "void" ? null : s.h > s.a ? "1" : s.h < s.a ? "2" : "X";
    const note = s === "void" ? "Mecz się nie odbył, stawki wróciły" : `${s.h}:${s.a}`;
    const { data: before } = await db().from("duels").select("status").eq("id", d.id).single();
    if (before?.status !== "accepted") return;
    const winner = must<string | null>(await db().rpc("duel_finish", { p_duel: d.id, p_result: res, p_note: note }));
    const { of } = await people(d.group_id, "");
    await notify([d.challenger, d.opponent], "challenges", { title: winner ? `⚔️ Pojedynek wygrywa ${of(winner).nick}!` : "⚔️ Pojedynek bez zwycięzcy", body: `${d.match.home} – ${d.match.away} ${note}. ${winner ? `Pula ${fmtMoney(Number(d.stake) * 2)}.` : "Stawki wróciły."}`, url: `/grupy/${d.group_id}?tab=pojedynki`, tag: `duel-${d.id}` }).catch(() => 0);
  }));
}

/* ---------------- Wspólny kupon ---------------- */

type Leg = { event_id: string; league: string; market_key: string; pick: string; odds: number };
const asLeg = (s: any): Leg => ({ event_id: s.event_id, league: s.league, market_key: s.market_key, pick: s.pick, odds: Number(s.book_odds ?? s.odds) });

export async function sharedData(groupId: string, me: string): Promise<{ slips: SharedView[] }> {
  const { of } = await people(groupId, me);
  const rows = must<any[]>(await db().from("shared_slips").select("*, shared_legs(*)").eq("group_id", groupId).neq("status", "cancelled").order("created_at", { ascending: false }).limit(20));
  return { slips: rows.map((s) => {
    const legs = s.shared_legs.sort((a: any, b: any) => a.created_at.localeCompare(b.created_at)).map((l: any) => ({ ...of(l.user_id), sel: l.selection }));
    return { id: s.id, title: s.title, stake: Number(s.stake), status: s.status, owner: of(s.created_by), legs, total: Math.round(legs.reduce((a: number, l: any) => a * l.sel.odds, 1) * 100) / 100 };
  }) };
}

async function openSlip(groupId: string, id: string) {
  const s = must<any>(await db().from("shared_slips").select("*, shared_legs(*)").eq("id", id).eq("group_id", groupId).maybeSingle());
  if (!s || s.status !== "open") throw new PlayError("Ten kupon jest już zamknięty");
  return s;
}

export async function sharedCreate(groupId: string, me: string, title: string, stake: number) {
  const { count } = await db().from("shared_slips").select("id", { count: "exact", head: true }).eq("group_id", groupId).eq("status", "open");
  if ((count ?? 0) >= 5) throw new PlayError("W grupie może być najwyżej 5 otwartych wspólnych kuponów");
  must(await db().from("shared_slips").insert({ group_id: groupId, created_by: me, title, stake }));
  const { of, ids } = await people(groupId, me);
  await notify(ids.filter((x) => x !== me), "challenges", { title: `🤝 Wspólny kupon: ${title}`, body: `${of(me).nick} czeka na Twój typ. Od osoby ${fmtMoney(stake)}.`, url: `/grupy/${groupId}?tab=wspolny`, tag: `shared-${groupId}` }).catch(() => 0);
}

export async function sharedJoin(groupId: string, me: string, id: string, leg: Leg, settings: UserSettings) {
  const s = await openSlip(groupId, id);
  const others = s.shared_legs.filter((l: any) => l.user_id !== me);
  const taken = new Set(others.flatMap((l: any) => selectionSlots(l.selection.event_id, l.selection.market_key, l.selection.pick)));
  if (selectionSlots(leg.event_id, leg.market_key, leg.pick).some((x) => taken.has(x))) throw new PlayError("Ktoś dodał już taki typ albo typ, który go wyklucza. Wybierz inny.");
  const p = await priceSlip({ selections: [leg], acceptChanges: true }, settings);
  if (!p.ok) throw new PlayError(p.error);
  if (p.live.size) throw new PlayError("Do wspólnego kuponu można dodać tylko mecz, który się jeszcze nie zaczął.");
  must(await db().from("shared_legs").upsert({ slip_id: id, user_id: me, selection: p.rows[0], created_at: new Date().toISOString() }, { onConflict: "slip_id,user_id" }));
}

export async function sharedLeave(groupId: string, me: string, id: string) {
  const s = await openSlip(groupId, id);
  if (s.created_by === me) must(await db().from("shared_slips").update({ status: "cancelled" }).eq("id", id).eq("status", "open"));
  else must(await db().from("shared_legs").delete().eq("slip_id", id).eq("user_id", me));
}

export async function sharedPlace(groupId: string, me: string, id: string, seen: number, settings: UserSettings) {
  const s = await openSlip(groupId, id);
  if (s.created_by !== me) throw new PlayError("Kupon stawia osoba, która go założyła");
  if (s.shared_legs.length < 2) throw new PlayError("Potrzeba co najmniej dwóch osób");
  const p = await priceSlip({ selections: s.shared_legs.map((l: any) => asLeg(l.selection)), acceptChanges: true }, settings, true);
  if (!p.ok) throw new PlayError(p.error);
  if (p.live.size) throw new PlayError("Któryś mecz już się rozpoczął. Ta osoba musi zmienić typ.");
  if (Math.abs(p.total - seen) > 0.011) {
    await Promise.all(s.shared_legs.map((l: any) => {
      const row = p.rows.find((r) => r.event_id === l.selection.event_id && r.market_key === l.selection.market_key && r.pick === l.selection.pick);
      return row ? db().from("shared_legs").update({ selection: row }).eq("slip_id", id).eq("user_id", l.user_id) : null;
    }));
    throw new PlayError(`Kurs zmienił się na ${p.total.toFixed(2)}. Sprawdź i postaw jeszcze raz.`);
  }
  const users: string[] = s.shared_legs.map((l: any) => l.user_id);
  const profs = must<any[]>(await db().from("profiles").select("id, settings").in("id", users));
  const rows = users.map((u) => { const st = sanitizeSettings(profs.find((x) => x.id === u)?.settings); return { user: u, stake_tax: st.stakeTax, win_tax_rate: st.winTaxRate, win_tax_threshold: st.winTaxThreshold }; });
  must(await db().rpc("shared_place", { p_user: me, p_slip: id, p_selections: p.rows, p_rows: rows }));
  await notify(users.filter((u) => u !== me), "challenges", { title: `🤝 Postawiony: ${s.title}`, body: `Kurs ${p.total.toFixed(2)}, Twoja część ${fmtMoney(s.stake)}. Trzymaj kciuki!`, url: "/kupony", tag: `shared-${id}` }).catch(() => 0);
}

/* ---------------- Typy na cały sezon ---------------- */

const seasonName = () => { const d = new Date(), y = d.getFullYear() - (d.getMonth() < 6 ? 1 : 0); return `${y}/${String((y + 1) % 100).padStart(2, "0")}`; };

async function poolBase(league: string) {
  const [table, l] = await Promise.all([standings(league).catch(() => []), leaders(league).catch(() => ({ goals: [], assists: [] }))]);
  const teams: Named[] = (table[0]?.rows ?? []).map((r) => ({ id: r.teamId, name: r.name, logo: r.logo }));
  return { state: poolState(table, l.goals), options: { teams: [...teams].sort((a, b) => a.name.localeCompare(b.name)), scorers: l.goals.map((g) => ({ id: g.id, name: g.name, logo: g.logo })), relegated: table[0]?.rows.filter((r) => r.zone?.label === "Spadek").length || 3 } };
}

export async function poolCreate(groupId: string, me: string, league: string, days: number) {
  const l = LEAGUE_BY_ID[league];
  if (!l || l.cup || league.startsWith("uefa.")) throw new PlayError("Wybierz ligę krajową");
  const { error } = await db().from("season_pools").insert({ group_id: groupId, league, season: seasonName(), deadline: new Date(Date.now() + days * 86400_000).toISOString(), created_by: me });
  if (error?.code === "23505") throw new PlayError("Typy na tę ligę już są w Waszej grupie");
  must({ data: null, error });
  const { of, ids } = await people(groupId, me);
  await notify(ids.filter((x) => x !== me), "challenges", { title: `👑 Kto wygra ${l.name}?`, body: `${of(me).nick} otwiera typy na cały sezon. Masz ${days} dni.`, url: `/grupy/${groupId}?tab=sezonowe`, tag: `pool-${groupId}` }).catch(() => 0);
}

export async function poolTip(groupId: string, me: string, id: string, t: { champion: string; relegated: string[]; scorer: string | null }) {
  const p = must<any>(await db().from("season_pools").select("*").eq("id", id).eq("group_id", groupId).maybeSingle());
  if (!p) throw new PlayError("Nie ma takich typów");
  if (Date.parse(p.deadline) <= Date.now()) throw new PlayError("Czas na typowanie już minął");
  const { options: o } = await poolBase(p.league);
  const team = (x: string) => o.teams.find((y) => y.id === x) ?? null;
  const champion = team(t.champion), relegated = [...new Set(t.relegated)].map(team).filter((x): x is Named => !!x);
  if (!champion) throw new PlayError("Wybierz mistrza");
  if (relegated.length !== o.relegated) throw new PlayError(`Wybierz spadkowiczów: ${o.relegated}`);
  if (relegated.some((r) => r.id === champion.id)) throw new PlayError("Mistrz nie może jednocześnie spaść");
  const scorer = t.scorer ? o.scorers.find((x) => x.id === t.scorer) ?? null : null;
  must(await db().from("season_tips").upsert({ pool_id: id, user_id: me, champion, relegated, scorer, updated_at: new Date().toISOString() }, { onConflict: "pool_id,user_id" }));
}

export async function poolsData(groupId: string, me: string): Promise<{ pools: PoolView[] }> {
  const { of } = await people(groupId, me);
  const rows = must<any[]>(await db().from("season_pools").select("*, season_tips(*)").eq("group_id", groupId).order("created_at", { ascending: false }).limit(12));
  return { pools: await Promise.all(rows.map(async (p) => {
    const base = await poolBase(p.league), closed = Date.parse(p.deadline) <= Date.now();
    const state = (p.result as PoolResult | null) ?? base.state;
    const tip = (t: any): SeasonTip => ({ champion: t.champion, relegated: t.relegated, scorer: t.scorer });
    const mine = p.season_tips.find((t: any) => t.user_id === me);
    return {
      id: p.id, league: p.league, season: p.season, deadline: p.deadline, closed, state, options: base.options,
      mine: mine ? tip(mine) : null, given: p.season_tips.map((t: any) => of(t.user_id).nick),
      tips: closed ? p.season_tips.map((t: any) => ({ ...of(t.user_id), tip: tip(t), points: state ? poolPoints(tip(t), state) : 0 })).sort((a: any, b: any) => b.points - a.points) : [],
    };
  })) };
}

async function settlePools() {
  // wcześniej niż w kwietniu żadna z tych lig się nie kończy
  const m = new Date().getMonth();
  if (m < 3 || m > 6) return;
  for (const p of must<any[]>(await db().from("season_pools").select("*").is("result", null).limit(100))) {
    const { state } = await poolBase(p.league);
    if (!state?.final || p.season !== seasonName()) continue;
    const upd = must<any[]>(await db().from("season_pools").update({ result: state }).eq("id", p.id).is("result", null).select("id"));
    if (!upd?.length) continue;
    const { of, ids } = await people(p.group_id, "");
    const tips = must<any[]>(await db().from("season_tips").select("*").eq("pool_id", p.id));
    const pts = tips.map((t) => ({ id: t.user_id, n: poolPoints(t, state) })), best = Math.max(0, ...pts.map((x) => x.n));
    await notify(ids, "challenges", { title: `👑 Mistrz: ${state.champion.name}`, body: best ? `Najlepsze typy sezonu: ${pts.filter((x) => x.n === best).map((x) => of(x.id).nick).join(", ")} (${best} pkt).` : "Nikt nie trafił ani jednego typu sezonu.", url: `/grupy/${p.group_id}?tab=sezonowe`, tag: `pool-${p.id}` }).catch(() => 0);
  }
}

/* ---------------- Czat, komentarze, reakcje ---------------- */

const msg = (c: any, of: (id: string) => Person): ChatMsg => ({ ...of(c.user_id), id: c.id, body: c.body, at: c.created_at });

export async function chatData(groupId: string, me: string): Promise<{ messages: ChatMsg[] }> {
  const { of } = await people(groupId, me);
  const rows = must<any[]>(await db().from("comments").select("*").eq("group_id", groupId).is("bet_id", null).order("created_at", { ascending: false }).limit(100));
  return { messages: rows.reverse().map((c) => msg(c, of)) };
}

/** Komentarze i reakcje pod kuponami grupy. */
export async function socialData(groupId: string, me: string): Promise<Social> {
  const { of } = await people(groupId, me);
  const since = new Date(Date.now() - 60 * 86400_000).toISOString();
  const [cs, rs] = await Promise.all([
    db().from("comments").select("*").eq("group_id", groupId).not("bet_id", "is", null).gte("created_at", since).order("created_at", { ascending: false }).limit(1000).then((r: any) => must<any[]>(r)),
    db().from("reactions").select("*").eq("group_id", groupId).gte("created_at", since).order("created_at", { ascending: false }).limit(1000).then((r: any) => must<any[]>(r)),
  ]);
  const out: Social = { comments: {}, reactions: {} };
  for (const c of cs.reverse()) (out.comments[c.bet_id] ??= []).push(msg(c, of));
  for (const r of rs) {
    const l = (out.reactions[r.bet_id] ??= []);
    let x = l.find((y) => y.emoji === r.emoji);
    if (!x) l.push((x = { emoji: r.emoji, count: 0, mine: false, nicks: [] }));
    x.count++;
    x.nicks.push(of(r.user_id).nick);
    if (r.user_id === me) x.mine = true;
  }
  return out;
}

async function betInGroup(groupId: string, betId: string): Promise<string> {
  const { data: b } = await db().from("bets").select("user_id").eq("id", betId).maybeSingle();
  const { data: m } = b ? await db().from("group_members").select("user_id").eq("group_id", groupId).eq("user_id", b.user_id).maybeSingle() : { data: null };
  if (!m) throw new PlayError("Nie ma takiego kuponu w tej grupie");
  return b.user_id;
}

const lastPost = new Map<string, number>();
export async function comment(groupId: string, me: string, body: string, betId: string | null) {
  if (Date.now() - (lastPost.get(me) ?? 0) < 700) throw new PlayError("Trochę wolniej :)");
  lastPost.set(me, Date.now());
  const owner = betId ? await betInGroup(groupId, betId) : null;
  must(await db().from("comments").insert({ group_id: groupId, user_id: me, bet_id: betId, body }));
  const { of, ids } = await people(groupId, me);
  const to = owner ? [owner].filter((x) => x !== me) : ids.filter((x) => x !== me);
  await notify(to, "friends", { title: owner ? `💬 ${of(me).nick} skomentował Twój kupon` : `💬 ${of(me).nick}`, body: body.slice(0, 140), url: `/grupy/${groupId}?tab=${owner ? "kupony" : "czat"}`, tag: `chat-${groupId}` }).catch(() => 0);
}
export async function removeComment(groupId: string, me: string, id: string) {
  const { data: g } = await db().from("groups").select("owner_id").eq("id", groupId).single();
  let q = db().from("comments").delete().eq("id", id).eq("group_id", groupId);
  if (g?.owner_id !== me) q = q.eq("user_id", me);
  must(await q);
}
export async function react(groupId: string, me: string, betId: string, emoji: string | null) {
  await betInGroup(groupId, betId);
  if (emoji) must(await db().from("reactions").upsert({ group_id: groupId, bet_id: betId, user_id: me, emoji, created_at: new Date().toISOString() }, { onConflict: "group_id,bet_id,user_id" }));
  else must(await db().from("reactions").delete().eq("group_id", groupId).eq("bet_id", betId).eq("user_id", me));
}

/* ---------------- Rozliczanie w tle ---------------- */

/** Wspólne kupony, na których mecz zaczął się, zanim je postawiono, zamykają się bez pobierania monet. */
async function expireShared() {
  const rows = must<any[]>(await db().from("shared_slips").select("id, created_at, shared_legs(selection)").eq("status", "open").limit(200));
  const dead = rows.filter((s) => s.shared_legs.some((l: any) => Date.parse(l.selection.kickoff) <= Date.now()) || Date.parse(s.created_at) < Date.now() - 14 * 86400_000).map((s) => s.id);
  if (dead.length) must(await db().from("shared_slips").update({ status: "cancelled" }).in("id", dead).eq("status", "open"));
}

async function closeSeasons() {
  const month = prevMonth(monthKey(Date.now()));
  const [groups, done] = await Promise.all([
    db().from("groups").select("id, created_at").limit(500).then((r: any) => must<any[]>(r)),
    db().from("season_months").select("group_id").eq("month", month).then((r: any) => must<any[]>(r)),
  ]);
  const have = new Set(done.map((d: any) => d.group_id));
  for (const g of groups.filter((x: any) => !have.has(x.id))) await closeSeason(g.id, g.created_at);
}

let last = 0;
export async function settlePlay(minGap = 45_000) {
  if (Date.now() - last < minGap) return;
  last = Date.now();
  await Promise.allSettled([settleDuels(), settleRounds(), expireShared(), closeSeasons(), settlePools()]);
}

