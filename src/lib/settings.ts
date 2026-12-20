import { DEFAULT_LEAGUES, LEAGUES, isLeague } from "./leagues";

export type UserSettings = {
  leagues: string[];
  oddsApiLeagues: string[];
  refreshSeconds: number;
  onlyWithOdds: boolean;
  startBalance: number;
};

export const DEFAULT_SETTINGS: UserSettings = {
  leagues: DEFAULT_LEAGUES,
  oddsApiLeagues: LEAGUES.filter((l) => l.oddsApiDefault).map((l) => l.id),
  refreshSeconds: 20,
  onlyWithOdds: false,
  startBalance: 10000,
};

export function sanitizeSettings(raw: unknown): UserSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<UserSettings>;
  const list = (v: unknown, fb: string[]) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && isLeague(x)) : fb);
  const leagues = list(r.leagues, DEFAULT_SETTINGS.leagues);
  return {
    leagues: leagues.length ? leagues : DEFAULT_SETTINGS.leagues,
    oddsApiLeagues: list(r.oddsApiLeagues, DEFAULT_SETTINGS.oddsApiLeagues),
    refreshSeconds: Math.min(300, Math.max(10, Number(r.refreshSeconds) || DEFAULT_SETTINGS.refreshSeconds)),
    onlyWithOdds: typeof r.onlyWithOdds === "boolean" ? r.onlyWithOdds : DEFAULT_SETTINGS.onlyWithOdds,
    startBalance: Math.min(10_000_000, Math.max(1, Number(r.startBalance) || DEFAULT_SETTINGS.startBalance)),
  };
}
