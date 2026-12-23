import type { BetRow } from "./db-types";

export type Period = "all" | "30" | "7";

export type GroupListItem = {
  id: string;
  name: string;
  code: string;
  isOwner: boolean;
  members: number;
  nicks: string[];
  openChallenges: number;
  createdAt: string;
};

export type MemberStats = {
  userId: string;
  nick: string;
  avatar: string | null;
  me: boolean;
  balance: number;
  joinedAt: string;
  profit: number;
  roi: number;
  winRate: number;
  bets: number;
  won: number;
  lost: number;
  pending: number;
  inPlay: number;
  avgOdds: number;
  bestOdds: number;
  form: ("W" | "L")[];
};

export type ChallengeEntry = { userId: string; nick: string; me: boolean; profit: number; bets: number; pending: number; place: number | null; prize: number };

export type ChallengeView = {
  id: string;
  title: string;
  status: "open" | "finished" | "cancelled";
  startsAt: string;
  endsAt: string;
  fee: number;
  pot: number;
  createdBy: string;
  mine: boolean;
  joined: boolean;
  entries: ChallengeEntry[];
};

export type GroupDetail = {
  id: string;
  name: string;
  code: string;
  isOwner: boolean;
  period: Period;
  table: MemberStats[];
  challenges: ChallengeView[];
  activity: (BetRow & { nick: string })[];
};
