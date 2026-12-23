import type { Badge, Named, PoolResult, SeasonLine, SeasonTip, TipResult } from "./play-logic";
import type { Selection } from "./types";

export type Person = { userId: string; nick: string; avatar: string | null; me: boolean };
export type MatchRef = { event_id: string; league: string; league_name: string; home: string; away: string; home_logo: string | null; away_logo: string | null; kickoff: string };

export type SeasonRow = Person & SeasonLine & { reset: boolean };
export type SeasonData = { month: string; start: number; rows: SeasonRow[]; history: { month: string; rows: { nick: string; userId: string; balance: number; place: number }[] }[] };

export type TipView = Person & { h: number; a: number; points: number | null };
export type RoundMatch = MatchRef & { locked: boolean; result: TipResult | null; mine: { h: number; a: number } | null; /** typy innych widać dopiero po rozpoczęciu meczu */ tips: TipView[]; given: number };
export type RoundView = { id: string; kind: "round" | "day"; title: string; day: string | null; done: boolean; matches: RoundMatch[]; table: (Person & { points: number })[] };
export type TyperData = { rounds: RoundView[]; ranking: (Person & { points: number; exact: number; hits: number; tips: number })[]; members: number };

export type DuelView = { id: string; match: MatchRef; stake: number; a: Person; b: Person; pickA: string; pickB: string | null; status: "waiting" | "accepted" | "declined" | "cancelled" | "expired" | "finished"; winner: string | null; note: string | null };
export type SharedView = { id: string; title: string; stake: number; status: "open" | "placed" | "cancelled"; owner: Person; legs: (Person & { sel: Selection & { book_odds: number } })[]; total: number };
export type PoolView = {
  id: string; league: string; season: string; deadline: string; closed: boolean; state: PoolResult | null;
  options: { teams: Named[]; scorers: Named[]; relegated: number };
  mine: SeasonTip | null; given: string[]; tips: (Person & { tip: SeasonTip; points: number })[];
};
export type ChatMsg = Person & { id: string; body: string; at: string };
export type Social = { comments: Record<string, ChatMsg[]>; reactions: Record<string, { emoji: string; count: number; mine: boolean; nicks: string[] }[]> };
export type PlayPart = "season" | "typer" | "duels" | "shared" | "pools" | "chat" | "social";
export type { Badge };

export const EMOJI = ["🔥", "👏", "😂", "😱", "🍀", "💀"];
export const PICK_PL: Record<string, string> = { "1": "wygra", X: "remis", "2": "wygra" };
export const pickName = (p: string | null, m: Pick<MatchRef, "home" | "away">) => (p === "1" ? m.home : p === "2" ? m.away : p === "X" ? "Remis" : "–");
