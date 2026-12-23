import "server-only";
import { supabaseAdmin } from "./supabase/admin";
import { normBet } from "./norm";
import { summarize } from "./analytics";
import type { BetRow } from "./db-types";
import type { ChallengeView, GroupDetail, GroupListItem, MemberStats, Period } from "./group-types";

/* eslint-disable @typescript-eslint/no-explicit-any */

const db = () => supabaseAdmin() as any;

export async function isMember(groupId: string, userId: string) {
  const { data } = await db().from("group_members").select("user_id").eq("group_id", groupId).eq("user_id", userId).maybeSingle();
  return !!data;
}

/** Czy dwie osoby są razem w jakiejś grupie. */
export async function shareGroup(a: string, b: string) {
  const { data } = await db().from("group_members").select("group_id, user_id").in("user_id", [a, b]);
  const mine = new Set((data ?? []).filter((r: any) => r.user_id === a).map((r: any) => r.group_id));
  return (data ?? []).some((r: any) => r.user_id === b && mine.has(r.group_id));
}

export async function myGroups(userId: string): Promise<GroupListItem[]> {
  const { data: mine, error } = await db().from("group_members").select("group_id").eq("user_id", userId);
  if (error) throw new Error(error.message);
  const ids = (mine ?? []).map((r: any) => r.group_id);
  if (!ids.length) return [];
  const [{ data: groups }, { data: members }, { data: open }] = await Promise.all([
    db().from("groups").select("id, name, invite_code, owner_id, created_at").in("id", ids),
    db().from("group_members").select("group_id, user_id, profiles(nick)").in("group_id", ids),
    db().from("challenges").select("group_id").in("group_id", ids).eq("status", "open"),
  ]);
  return (groups ?? [])
    .map((g: any) => {
      const ms = (members ?? []).filter((m: any) => m.group_id === g.id);
      return {
        id: g.id,
        name: g.name,
        code: g.invite_code,
        isOwner: g.owner_id === userId,
        members: ms.length,
        nicks: ms.map((m: any) => m.profiles?.nick ?? "gracz").slice(0, 6),
        openChallenges: (open ?? []).filter((c: any) => c.group_id === g.id).length,
        createdAt: g.created_at,
      } satisfies GroupListItem;
    })
    .sort((a: GroupListItem, b: GroupListItem) => a.createdAt.localeCompare(b.createdAt));
}

async function betsOf(userIds: string[], limit = 3000): Promise<BetRow[]> {
  if (!userIds.length) return [];
  const { data, error } = await db()
    .from("bets")
    .select("*, bet_selections(*)")
    .in("user_id", userIds)
    .order("placed_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []).map(normBet);
}

function statsFor(bets: BetRow[]) {
  const s = summarize(bets);
  const form = bets
    .filter((b) => b.status === "won" || b.status === "lost")
    .sort((a, b) => (b.settled_at ?? "").localeCompare(a.settled_at ?? ""))
    .slice(0, 5)
    .map((b) => (b.status === "won" ? "W" : "L"));
  const best = bets.filter((b) => b.status === "won").reduce((m, b) => Math.max(m, b.total_odds), 0);
  return { ...s, form, bestOdds: best };
}

/** Kończy wyzwania, którym minął czas (o ile kupony z ich okresu są już rozliczone). */
async function finishExpired(groupId: string) {
  const { data } = await db().from("challenges").select("id").eq("group_id", groupId).eq("status", "open").lte("ends_at", new Date().toISOString());
  for (const c of data ?? []) await db().rpc("finish_challenge", { p_challenge: c.id });
}

export async function finishAllExpired() {
  const { data } = await db().from("challenges").select("id").eq("status", "open").lte("ends_at", new Date().toISOString()).limit(100);
  let finished = 0;
  for (const c of data ?? []) {
    const { data: r } = await db().rpc("finish_challenge", { p_challenge: c.id });
    if (r === "finished") finished++;
  }
  return finished;
}

export async function groupDetail(groupId: string, userId: string, period: Period): Promise<GroupDetail> {
  await finishExpired(groupId);
  const [{ data: g }, { data: members }, { data: challenges }] = await Promise.all([
    db().from("groups").select("id, name, invite_code, owner_id, created_at").eq("id", groupId).single(),
    db().from("group_members").select("user_id, joined_at, profiles(nick, balance, avatar)").eq("group_id", groupId),
    db().from("challenges").select("*, challenge_entries(*)").eq("group_id", groupId).order("created_at", { ascending: false }).limit(30),
  ]);
  if (!members) throw new Error("Baza nie ma jeszcze nowych funkcji. Uruchom plik baza.sql w Supabase.");
  const ids: string[] = (members ?? []).map((m: any) => m.user_id);
  const nick = new Map<string, string>((members ?? []).map((m: any) => [m.user_id, m.profiles?.nick || "gracz"]));
  const bets = await betsOf(ids);
  const from = period === "all" ? 0 : Date.now() - Number(period) * 86400_000;

  const table: MemberStats[] = (members ?? []).map((m: any) => {
    const own = bets.filter((b) => b.user_id === m.user_id && Date.parse(b.placed_at) >= from);
    const s = statsFor(own);
    return {
      userId: m.user_id,
      nick: nick.get(m.user_id)!,
      avatar: m.profiles?.avatar ?? null,
      me: m.user_id === userId,
      balance: Number(m.profiles?.balance ?? 0),
      joinedAt: m.joined_at,
      profit: s.profit,
      roi: s.roi,
      winRate: s.winRate,
      bets: s.total - s.cancelled,
      won: s.won,
      lost: s.lost,
      pending: s.pending,
      inPlay: s.inPlay,
      avgOdds: s.avgOdds,
      bestOdds: s.bestOdds,
      form: s.form,
    };
  });
  table.sort((a, b) => b.profit - a.profit || b.roi - a.roi || a.nick.localeCompare(b.nick));

  const views: ChallengeView[] = (challenges ?? []).map((c: any) => {
    const entries = (c.challenge_entries ?? []).map((e: any) => {
      let profit = e.profit === null ? null : Number(e.profit);
      let count = e.bets_count ?? 0;
      let pending = 0;
      if (c.status === "open") {
        const start = Math.max(Date.parse(c.starts_at), Date.parse(e.joined_at));
        const end = Date.parse(c.ends_at);
        const own = bets.filter((b) => b.user_id === e.user_id && Date.parse(b.placed_at) >= start && Date.parse(b.placed_at) < end && b.status !== "cancelled");
        const done = own.filter((b) => b.status !== "pending");
        profit = done.reduce((a, b) => a + (b.payout - b.stake), 0);
        count = done.length;
        pending = own.length - done.length;
      }
      return { userId: e.user_id, nick: nick.get(e.user_id) ?? "były członek", me: e.user_id === userId, profit: profit ?? 0, bets: count, pending, place: e.place, prize: Number(e.prize ?? 0) };
    });
    entries.sort((a: any, b: any) => (c.status === "finished" ? (a.place ?? 99) - (b.place ?? 99) : Number(b.bets > 0) - Number(a.bets > 0) || b.profit - a.profit));
    const fee = Number(c.entry_fee);
    return {
      id: c.id,
      title: c.title,
      status: c.status,
      startsAt: c.starts_at,
      endsAt: c.ends_at,
      fee,
      pot: fee * entries.length,
      createdBy: nick.get(c.created_by) ?? "gracz",
      mine: c.created_by === userId,
      joined: entries.some((e: any) => e.me),
      entries,
    };
  }).filter((c: ChallengeView) => c.status !== "cancelled");

  const activity = bets.slice(0, 40).map((b) => ({ ...b, nick: nick.get(b.user_id ?? "") ?? "gracz" }));

  return {
    id: g.id,
    name: g.name,
    code: g.invite_code,
    isOwner: g.owner_id === userId,
    period,
    table,
    challenges: views,
    activity,
  };
}

export async function memberDetail(groupId: string, memberId: string) {
  const [{ data: prof }, bets] = await Promise.all([
    db().from("profiles").select("nick, balance, avatar").eq("id", memberId).single(),
    betsOf([memberId], 300),
  ]);
  const s = statsFor(bets);
  return { userId: memberId, nick: prof?.nick || "gracz", avatar: (prof?.avatar ?? null) as string | null, balance: Number(prof?.balance ?? 0), stats: s, bets };
}
