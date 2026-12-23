import { ADDED_LEAGUES, DEFAULT_LEAGUES, LEAGUES, LEAGUE_BY_ID, isLeague } from "./leagues";

export type NotifyKind = "goals" | "results" | "friends" | "challenges" | "favorites";
export type FavTeam = { id: string; name: string; league: string; logo: string | null };

export type UserSettings = {
  /** które powiadomienia wysyłać na telefon */
  notify: Record<NotifyKind, boolean>;
  leagues: string[];
  /** ulubione drużyny: ich mecze na górze Startu i powiadomienia */
  favorites: FavTeam[];
  /** dźwięk przy golu i wygranej */
  sounds: boolean;
  /** wersja listy rozgrywek: przy starszej dokładamy nowe puchary do już zapisanych wyborów */
  leaguesV: number;
  oddsApiLeagues: string[];
  refreshSeconds: number;
  onlyWithOdds: boolean;
  startBalance: number;
  /** dodatkowa marża bukmachera w kreatorze zakładów, za każdy typ ponad pierwszy (0.04 = 4%) */
  sgpMargin: number;
  /** podatek od gier potrącany od stawki (PL: 12%) */
  stakeTax: number;
  /** podatek od wygranej (PL: 10%) … */
  winTaxRate: number;
  /** … gdy jednorazowa wygrana przekracza próg (PL: 2280 zł) */
  winTaxThreshold: number;
  /** pokazuj rynki wyliczane z kursów bukmachera (podwójna szansa, dokładny wynik itd.) */
  showDerived: boolean;
};

export const DEFAULT_SETTINGS: UserSettings = {
  notify: { goals: true, results: true, friends: true, challenges: true, favorites: true },
  favorites: [],
  sounds: true,
  leagues: DEFAULT_LEAGUES,
  leaguesV: 5,
  oddsApiLeagues: LEAGUES.filter((l) => l.oddsApiDefault).map((l) => l.id),
  refreshSeconds: 20,
  onlyWithOdds: false,
  startBalance: 10000,
  sgpMargin: 0.04,
  stakeTax: 0.12,
  winTaxRate: 0.1,
  winTaxThreshold: 2280,
  showDerived: true,
};

export function sanitizeSettings(raw: unknown): UserSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<UserSettings>;
  const list = (v: unknown, fb: string[]) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && isLeague(x)) : fb);
  let leagues = list(r.leagues, DEFAULT_SETTINGS.leagues);
  // kto zapisał ustawienia, zanim doszły puchary, dostaje puchary krajów, których ligi śledzi
  const v = Number(r.leaguesV ?? 1);
  if (leagues.length && v < 3) {
    const countries = new Set(leagues.map((id) => LEAGUE_BY_ID[id].country));
    leagues = [...new Set([...leagues, ...LEAGUES.filter((l) => l.cup && (v < 2 || l.superCup) && countries.has(l.country)).map((l) => l.id)])];
  }
  // liga saudyjska doszła później: dokładamy ją raz, potem można ją wyłączyć
  if (leagues.length && v < 4) leagues = [...new Set([...leagues, "ksa.1", "ksa.kings.cup"])];
  if (leagues.length && v < 5) leagues = [...new Set([...leagues, ...ADDED_LEAGUES])];
  const n = (r.notify && typeof r.notify === "object" ? r.notify : {}) as Partial<Record<NotifyKind, unknown>>;
  const on = (k: NotifyKind) => (typeof n[k] === "boolean" ? (n[k] as boolean) : DEFAULT_SETTINGS.notify[k]);
  return {
    notify: { goals: on("goals"), results: on("results"), friends: on("friends"), challenges: on("challenges"), favorites: on("favorites") },
    favorites: favs(r.favorites),
    sounds: typeof r.sounds === "boolean" ? r.sounds : DEFAULT_SETTINGS.sounds,
    leaguesV: 5,
    leagues: leagues.length ? leagues : DEFAULT_SETTINGS.leagues,
    oddsApiLeagues: list(r.oddsApiLeagues, DEFAULT_SETTINGS.oddsApiLeagues),
    refreshSeconds: Math.min(300, Math.max(10, Number(r.refreshSeconds) || DEFAULT_SETTINGS.refreshSeconds)),
    onlyWithOdds: typeof r.onlyWithOdds === "boolean" ? r.onlyWithOdds : DEFAULT_SETTINGS.onlyWithOdds,
    startBalance: Math.min(10_000_000, Math.max(1, Number(r.startBalance) || DEFAULT_SETTINGS.startBalance)),
    sgpMargin: frac(r.sgpMargin, DEFAULT_SETTINGS.sgpMargin, 0.25),
    stakeTax: frac(r.stakeTax, DEFAULT_SETTINGS.stakeTax, 0.5),
    winTaxRate: frac(r.winTaxRate, DEFAULT_SETTINGS.winTaxRate, 0.5),
    showDerived: typeof r.showDerived === "boolean" ? r.showDerived : DEFAULT_SETTINGS.showDerived,
    winTaxThreshold: Number.isFinite(Number(r.winTaxThreshold)) && Number(r.winTaxThreshold) >= 0 ? Number(r.winTaxThreshold) : DEFAULT_SETTINGS.winTaxThreshold,
  };
}

function favs(v: unknown): FavTeam[] {
  if (!Array.isArray(v)) return [];
  const ok = v.filter((t): t is FavTeam => !!t && typeof t === "object" && /^\d{1,9}$/.test(String(t.id)) && typeof t.name === "string" && isLeague(String(t.league)));
  return [...new Map(ok.map((t) => [String(t.id), { id: String(t.id), name: t.name.slice(0, 60), league: t.league, logo: typeof t.logo === "string" && t.logo.startsWith("https://a.espncdn.com/") ? t.logo : null }])).values()].slice(0, 20);
}

function frac(v: unknown, fb: number, max: number): number {
  const n = Number(v);
  return v !== undefined && v !== null && v !== "" && Number.isFinite(n) && n >= 0 && n <= max ? n : fb;
}

/** Ile trafia do gry, ile wynosi wygrana brutto, podatek i kwota na rękę – jak na kuponie u bukmachera. */
export function taxBreakdown(stake: number, odds: number, s: Pick<UserSettings, "stakeTax" | "winTaxRate" | "winTaxThreshold">) {
  const r2 = (x: number) => Math.round(x * 100) / 100;
  const net = r2(stake * (1 - s.stakeTax));
  const gross = r2(net * odds);
  const winTax = gross > s.winTaxThreshold ? r2(gross * s.winTaxRate) : 0;
  return { stakeTaxAmount: r2(stake - net), net, gross, winTax, payout: r2(gross - winTax) };
}
