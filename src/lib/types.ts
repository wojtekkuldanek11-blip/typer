export type EventState = "pre" | "in" | "post" | "void";

export type Team = {
  id: string;
  name: string;
  short: string;
  abbr: string;
  logo: string | null;
  score: number | null;
  form?: string;
};

export type GoalEvent = {
  minute: string;
  teamId: string;
  playerId: string | null;
  player: string;
  ownGoal: boolean;
  penalty: boolean;
};

export type CardEvent = { minute: string; teamId: string; player: string; red: boolean };

export type MainOdds = {
  source: string;
  home: number | null;
  draw: number | null;
  away: number | null;
  total: { line: number; over: number; under: number } | null;
};

export type MatchEvent = {
  id: string;
  league: string;
  leagueName: string;
  date: string;            // ISO
  day: string;             // klucz dnia ESPN (YYYYMMDD)
  state: EventState;
  statusName: string;      // np. STATUS_FULL_TIME
  statusDetail: string;    // np. "FT", "HT", "67'"
  clock: string;
  completed: boolean;
  home: Team;
  away: Team;
  goals: GoalEvent[];
  cards: CardEvent[];
  odds: MainOdds | null;
  venue?: string;
};

export type MarketCode =
  | "1X2" | "HT_1X2" | "OU" | "BTTS"
  | "ANY_GOAL" | "FIRST_GOAL" | "LAST_GOAL" | "GOAL_2PLUS"
  | "PLAYER_STAT" | "RED_CARD";

export type Outcome = {
  pick: string;
  label: string;
  odds: number;
  line?: number | null;
  playerId?: string | null;
  playerName?: string | null;
  teamSide?: "home" | "away" | null;
  /** dla PLAYER_STAT: klucz statystyki ESPN */
  stat?: string | null;
};

export type Market = {
  code: MarketCode;
  key: string;             // unikalny w obrębie meczu, np. "OU:2.5" albo "PLAYER_STAT:goalAssists"
  label: string;
  group: "Wynik" | "Gole" | "Strzelcy" | "Zawodnicy";
  source: string;
  outcomes: Outcome[];
};

export type Selection = {
  event_id: string;
  league: string;
  league_name: string;
  home: string;
  away: string;
  home_logo: string | null;
  away_logo: string | null;
  kickoff: string;
  market: MarketCode;
  market_key: string;
  market_label: string;
  pick: string;
  pick_label: string;
  line: number | null;
  player_id: string | null;
  player_name: string | null;
  stat: string | null;
  odds: number;
  source: string;
};

export type PlayerLine = {
  id: string;
  name: string;
  teamId: string;
  starter: boolean;
  subbedIn: boolean;
  played: boolean;
  position: string;
  stats: Record<string, number>;
};

export type MatchDetail = {
  event: MatchEvent;
  halftime: { home: number; away: number } | null;
  regulation: { home: number; away: number } | null;
  timeline: { minute: string; type: string; text: string; teamId: string | null; player: string | null }[];
  teamStats: { label: string; home: string; away: string; homeNum: number; awayNum: number }[];
  lineups: { teamId: string; formation: string | null; players: PlayerLine[] }[];
  hasPlayerStats: boolean;
};
