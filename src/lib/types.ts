export type EventState = "pre" | "in" | "post" | "void";

export type Team = {
  id: string;
  name: string;
  short: string;
  abbr: string;
  logo: string | null;
  score: number | null;
  form?: string;
  /** kolor klubowy (hex bez #) */
  color?: string | null;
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
  /** handicap (DraftKings „spread”): linia dla gospodarzy, np. -1.5 */
  spread?: { line: number; home: number; away: number } | null;
  /** jeden z kursów wyliczony z pozostałych, bo bukmacher go zdjął (tylko do wyceny wykupu, nie do obstawiania) */
  implied?: boolean;
  /** kursy z chwili otwarcia rynku (total tylko przy tej samej linii) */
  open?: { home: number | null; draw: number | null; away: number | null; over: number | null; under: number | null };
};

export type MatchEvent = {
  id: string;
  league: string;
  leagueName: string;
  leagueLogo?: string | null;
  /** runda pucharu, np. "1/8 finału" */
  round?: string | null;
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
  /** kursy w trakcie meczu (tylko bieżące, bez cofania się do kursów sprzed meczu); null = zawieszone lub brak */
  liveOdds?: MainOdds | null;
  /** dlaczego nie można teraz obstawiać na żywo; null = można */
  liveClosed?: string | null;
  venue?: string;
};

export type MarketCode =
  | "1X2" | "HT_1X2" | "SH_1X2" | "OU" | "BTTS" | "DC" | "DNB" | "CS" | "HANDICAP" | "FIRST_TEAM" | "BTTS_OR_O25"
  | "HT_OU" | "TEAM_OU" | "HT_TEAM_OU" | "CORNERS_OU"
  | "ANY_GOAL" | "FIRST_GOAL" | "LAST_GOAL" | "GOAL_2PLUS" | "GOAL_3PLUS"
  | "PLAYER_STAT" | "RED_CARD" | "CARD";

export type Outcome = {
  pick: string;
  label: string;
  odds: number;
  /** kurs otwarcia u bukmachera */
  open?: number | null;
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
  group: "Wynik" | "Gole" | "Połowy" | "Drużyny" | "Strzelcy" | "Zawodnicy" | "Rożne";
  source: string;
  /** true = kurs wyliczony modelem z prawdziwych kursów bukmachera (bukmacher nie podaje go wprost) */
  derived?: boolean;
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
  corners: { home: number; away: number } | null;
  /** zdarzenia z prawdziwą pozycją na boisku (ESPN), 0–100; gospodarze atakują w prawo */
  pitch: PitchEvent[];
  commentary: CommentaryItem[];
  h2h: PastGame[];
  lastGames: { teamId: string; games: PastGame[] }[];
};

export type PitchKind = "goal" | "on" | "off" | "blocked" | "foul" | "corner" | "offside" | "yellow" | "red";
export type PitchEvent = { id: string; kind: PitchKind; side: "home" | "away"; minute: string; player: string | null; x: number; y: number; x2: number | null; y2: number | null };
export type CommentaryItem = { id: string; minute: string; type: string; label: string; side: "home" | "away" | null; player: string | null; second: string | null };
export type PastGame = {
  id: string; date: string; competition: string;
  home: { id: string; name: string; logo: string | null; score: number | null };
  away: { id: string; name: string; logo: string | null; score: number | null };
};

export type StandingRow = {
  rank: number; teamId: string; name: string; short: string; logo: string | null;
  played: number; won: number; drawn: number; lost: number; gf: number; ga: number; gd: number; points: number;
  zone: { label: string; color: string } | null;
};
export type StandingGroup = { name: string; rows: StandingRow[] };
