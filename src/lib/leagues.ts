export type League = {
  id: string;           // kod ESPN
  name: string;
  country: string;
  /** klucz w The Odds API – używany, gdy DraftKings nie wycenia meczu */
  oddsApiKey?: string;
  /** czy domyślnie pobierać kursy z The Odds API (kosztuje kredyty) */
  oddsApiDefault?: boolean;
  /** kod flagi (flagcdn.com) */
  flag: string;
};

export const LEAGUES: League[] = [
  { id: "eng.1", flag: "gb-eng", name: "Premier League", country: "Anglia", oddsApiKey: "soccer_epl" },
  { id: "esp.1", flag: "es", name: "LaLiga", country: "Hiszpania", oddsApiKey: "soccer_spain_la_liga" },
  { id: "ger.1", flag: "de", name: "Bundesliga", country: "Niemcy", oddsApiKey: "soccer_germany_bundesliga" },
  { id: "ita.1", flag: "it", name: "Serie A", country: "Włochy", oddsApiKey: "soccer_italy_serie_a" },
  { id: "fra.1", flag: "fr", name: "Ligue 1", country: "Francja", oddsApiKey: "soccer_france_ligue_one" },
  { id: "uefa.champions", flag: "eu", name: "Liga Mistrzów", country: "Europa", oddsApiKey: "soccer_uefa_champs_league" },
  { id: "uefa.europa", flag: "eu", name: "Liga Europy", country: "Europa", oddsApiKey: "soccer_uefa_europa_league" },
  { id: "uefa.europa.conf", flag: "eu", name: "Liga Konferencji", country: "Europa", oddsApiKey: "soccer_uefa_europa_conference_league" },
  { id: "pol.1", flag: "pl", name: "Ekstraklasa", country: "Polska", oddsApiKey: "soccer_poland_ekstraklasa", oddsApiDefault: true },
  { id: "eng.2", flag: "gb-eng", name: "Championship", country: "Anglia", oddsApiKey: "soccer_efl_champ" },
  { id: "ned.1", flag: "nl", name: "Eredivisie", country: "Holandia", oddsApiKey: "soccer_netherlands_eredivisie" },
  { id: "por.1", flag: "pt", name: "Liga Portugal", country: "Portugalia", oddsApiKey: "soccer_portugal_primeira_liga" },
];

export const LEAGUE_BY_ID: Record<string, League> = Object.fromEntries(LEAGUES.map((l) => [l.id, l]));

export const DEFAULT_LEAGUES = ["eng.1", "esp.1", "ger.1", "ita.1", "fra.1", "uefa.champions", "uefa.europa", "pol.1"];

export function isLeague(id: string): boolean {
  return id in LEAGUE_BY_ID;
}

export function flagUrl(code: string): string {
  return `https://flagcdn.com/w40/${code}.png`;
}
