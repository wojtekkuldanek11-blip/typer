import "server-only";
import { eventsForDays, findEvent } from "./espn";
import { fmtMoney } from "./format";
import { notify } from "./push";
import { favLeagues } from "./service";
import { sanitizeSettings, type FavTeam } from "./settings";
import type { MatchEvent } from "./types";
import { dayKeyFromIso, dayRange } from "./util";
import { supabaseAdmin } from "./supabase/admin";

/* eslint-disable @typescript-eslint/no-explicit-any */
const db = () => supabaseAdmin() as any;

/** true tylko za pierwszym razem dla danego klucza. */
async function once(key: string): Promise<boolean> {
  const { data, error } = await db().from("push_log").upsert({ key }, { onConflict: "key", ignoreDuplicates: true }).select("key");
  return !error && !!data?.length;
}

type Watch = { league: string; kickoff: string; users: Set<string>; fans: Set<string>; event?: MatchEvent };

/** Mecze ulubionych drużyn wszystkich osób z włączonymi powiadomieniami. */
async function favoriteMatches(into: Map<string, Watch>) {
  const { data: subs } = await db().from("push_subscriptions").select("user_id").limit(1000);
  const ids = [...new Set((subs ?? []).map((s: any) => s.user_id))];
  if (!ids.length) return;
  const { data: profs } = await db().from("profiles").select("id, settings").in("id", ids);
  const fans = new Map<string, Set<string>>();
  const teams: FavTeam[] = [];
  for (const p of profs ?? []) for (const t of sanitizeSettings(p.settings).favorites) {
    teams.push(t);
    fans.set(t.id, (fans.get(t.id) ?? new Set()).add(p.id));
  }
  if (!teams.length) return;
  const now = Date.now();
  const { events } = await eventsForDays(favLeagues(teams), dayRange(-1, 0), dayKeyFromIso(new Date().toISOString()));
  for (const e of events) {
    const who = [...(fans.get(e.home.id) ?? []), ...(fans.get(e.away.id) ?? [])];
    const t = Date.parse(e.date);
    if (!who.length || (e.state !== "in" && e.state !== "post") || t < now - 3.5 * 3600_000) continue;
    const x = into.get(e.id) ?? { league: e.league, kickoff: e.date, users: new Set<string>(), fans: new Set<string>() };
    x.event = e;
    who.forEach((u) => x.fans.add(u));
    into.set(e.id, x);
  }
}

/** Gole w meczach z kuponów i ulubionych drużyn, a dla ulubionych także początek i koniec meczu. */
async function goals() {
  const now = Date.now();
  const { data } = await db()
    .from("bet_selections")
    .select("event_id, league, kickoff, user_id, bets!inner(status)")
    .eq("bets.status", "pending")
    .lte("kickoff", new Date(now).toISOString())
    .gte("kickoff", new Date(now - 3.5 * 3600_000).toISOString())
    .limit(1000);
  const byEvent = new Map<string, Watch>();
  for (const r of data ?? []) {
    const x = byEvent.get(r.event_id) ?? { league: r.league, kickoff: r.kickoff, users: new Set<string>(), fans: new Set<string>() };
    x.users.add(r.user_id);
    byEvent.set(r.event_id, x);
  }
  await favoriteMatches(byEvent).catch(() => null);
  await Promise.all([...byEvent].map(async ([id, x]) => {
    const e = x.users.size ? await findEvent(x.league, id, x.kickoff, true).catch(() => null) : x.event;
    if (!e || e.state === "pre" || e.state === "void" || e.home.score === null || e.away.score === null) return;
    const url = `/mecz/${e.league}/${e.id}`, names = `${e.home.short} – ${e.away.short}`;
    const fans = [...x.fans];
    if (fans.length && e.state === "in" && now - Date.parse(e.date) < 20 * 60_000 && (await once(`fav-start:${id}`))) {
      await notify(fans, "favorites", { title: `▶️ Zaczęło się: ${names}`, body: `${e.leagueName}. Dam znać o golach i wyniku.`, url, tag: `match-${id}` });
    }
    const { data: side } = await db().rpc("claim_score", { p_event: id, p_home: e.home.score, p_away: e.away.score });
    if (side === "home" || side === "away" || side === "both") {
      const g = e.goals[e.goals.length - 1];
      const who = side === "home" ? e.home.short : side === "away" ? e.away.short : "obie drużyny";
      const title = `⚽ GOL! ${e.home.short} ${e.home.score}:${e.away.score} ${e.away.short}`;
      const body = g && g.player && side !== "both" ? `${g.player}${g.ownGoal ? " (samobójczy)" : ""} ${g.minute}.` : `Strzela: ${who}.`;
      await notify([...x.users], "goals", { title, body: `${body} Masz ten mecz na kuponie.`, url, tag: `goal-${id}` });
      await notify(fans.filter((u) => !x.users.has(u)), "favorites", { title, body, url, tag: `goal-${id}` });
    }
    if (fans.length && e.completed && (await once(`fav-end:${id}`))) {
      await notify(fans, "favorites", { title: `🏁 Koniec: ${e.home.short} ${e.home.score}:${e.away.score} ${e.away.short}`, body: `${e.leagueName}. Zobacz statystyki meczu.`, url, tag: `match-${id}` });
    }
  }));
}

/** Wyzwania, które kończą się w ciągu godziny. */
async function challenges() {
  const now = Date.now();
  const { data } = await db()
    .from("challenges")
    .select("id, title, group_id, starts_at, ends_at, challenge_entries(user_id)")
    .eq("status", "open")
    .gt("ends_at", new Date(now).toISOString())
    .lte("ends_at", new Date(now + 3600_000).toISOString())
    .limit(100);
  for (const c of data ?? []) {
    if (Date.parse(c.ends_at) - Date.parse(c.starts_at) < 2 * 3600_000) continue; // bardzo krótkie wyzwanie: przypomnienie bez sensu
    if (!(await once(`challenge-hour:${c.id}`))) continue;
    const min = Math.max(1, Math.round((Date.parse(c.ends_at) - now) / 60_000));
    await notify(c.challenge_entries.map((x: any) => x.user_id), "challenges", {
      title: `⏳ ${c.title}: ${min >= 55 ? "została godzina" : `zostało ${min} min`}`,
      body: "Liczą się jeszcze kupony postawione przed końcem.",
      url: `/grupy/${c.group_id}`,
      tag: `challenge-${c.id}`,
    });
  }
}

let last = 0;
/** Sprawdza gole i wyzwania. Woła to harmonogram oraz każda otwarta aplikacja. */
export async function notifyTick() {
  if (Date.now() - last < 25_000) return;
  last = Date.now();
  const { count } = await db().from("push_subscriptions").select("endpoint", { count: "exact", head: true });
  if (!count) return;
  await Promise.allSettled([goals(), challenges()]);
}

/** Kupon się rozliczył. */
export async function notifySettled(betIds: string[]) {
  if (!betIds.length) return;
  const { data } = await db().from("bets").select("id, user_id, status, stake, payout, total_odds, bet_selections(home, away, pick_label)").in("id", betIds);
  await Promise.allSettled((data ?? []).map((b: any) => {
    const s = b.bet_selections ?? [];
    const what = s.length === 1 ? `${s[0].pick_label} (${s[0].home} – ${s[0].away})` : `Kupon z ${s.length} typami`;
    const profit = Number(b.payout) - Number(b.stake);
    const msg =
      b.status === "won" ? { title: `✅ Wygrana! ${fmtMoney(b.payout)}`, body: `${what}, kurs ${Number(b.total_odds).toFixed(2)}. Zysk ${profit >= 0 ? "+" : "−"}${fmtMoney(Math.abs(profit))}.` } :
      b.status === "lost" ? { title: "❌ Kupon przegrany", body: `${what}. Stawka ${fmtMoney(b.stake)}.` } :
      { title: "↩️ Zwrot stawki", body: `${what}. Wróciło ${fmtMoney(b.payout)}.` };
    return notify([b.user_id], "results", { ...msg, url: "/kupony", tag: `bet-${b.id}` });
  }));
}

/** Znajomi z grup dowiadują się o nowym kuponie. */
export async function notifyFriendsBet(userId: string, betId: string) {
  const { data: mine } = await db().from("group_members").select("group_id").eq("user_id", userId);
  const groups = (mine ?? []).map((g: any) => g.group_id);
  if (!groups.length) return;
  const [{ data: members }, { data: prof }, { data: b }] = await Promise.all([
    db().from("group_members").select("group_id, user_id").in("group_id", groups).neq("user_id", userId),
    db().from("profiles").select("nick").eq("id", userId).maybeSingle(),
    db().from("bets").select("stake, total_odds, bet_selections(pick_label, home, away)").eq("id", betId).single(),
  ]);
  const groupOf = new Map<string, string>((members ?? []).map((m: any) => [m.user_id, m.group_id]));
  if (!groupOf.size || !b) return;
  const s = b.bet_selections ?? [];
  const what = s.length === 1 ? `${s[0].pick_label} (${s[0].home} – ${s[0].away})` : s.slice(0, 3).map((x: any) => x.pick_label).join(", ") + (s.length > 3 ? ` i ${s.length - 3} więcej` : "");
  const byGroup = new Map<string, string[]>();
  for (const [u, g] of groupOf) byGroup.set(g, [...(byGroup.get(g) ?? []), u]);
  await Promise.allSettled([...byGroup].map(([g, users]) => notify(users, "friends", {
    title: `🎟️ ${prof?.nick ?? "Znajomy"} postawił kupon`,
    body: `${what}. Stawka ${fmtMoney(b.stake)}, kurs ${Number(b.total_odds).toFixed(2)}.`,
    url: `/grupy/${g}/gracz/${userId}`,
    tag: `friend-${betId}`,
  })));
}
