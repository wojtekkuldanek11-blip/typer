export type League = {
  id: string;           // kod ESPN
  name: string;
  country: string;
  /** klucz w The Odds API – używany, gdy DraftKings nie wycenia meczu */
  oddsApiKey?: string;
  /** czy domyślnie pobierać kursy z The Odds API (kosztuje kredyty) */
  oddsApiDefault?: boolean;
  /** puchar krajowy: bez tabeli, z rundami i ewentualną dogrywką */
  cup?: boolean;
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
  { id: "eng.2", flag: "gb-eng", name: "Championship", country: "Anglia", oddsApiKey: "soccer_efl_champ" },
  { id: "ned.1", flag: "nl", name: "Eredivisie", country: "Holandia", oddsApiKey: "soccer_netherlands_eredivisie" },
  { id: "por.1", flag: "pt", name: "Liga Portugal", country: "Portugalia", oddsApiKey: "soccer_portugal_primeira_liga" },
  { id: "eng.fa", flag: "gb-eng", name: "FA Cup", country: "Anglia", cup: true, oddsApiKey: "soccer_fa_cup" },
  { id: "eng.league_cup", flag: "gb-eng", name: "Carabao Cup", country: "Anglia", cup: true, oddsApiKey: "soccer_england_efl_cup" },
  { id: "esp.copa_del_rey", flag: "es", name: "Puchar Króla", country: "Hiszpania", cup: true, oddsApiKey: "soccer_spain_copa_del_rey" },
  { id: "ger.dfb_pokal", flag: "de", name: "Puchar Niemiec", country: "Niemcy", cup: true, oddsApiKey: "soccer_germany_dfb_pokal" },
  { id: "ita.coppa_italia", flag: "it", name: "Puchar Włoch", country: "Włochy", cup: true, oddsApiKey: "soccer_italy_coppa_italia" },
  { id: "fra.coupe_de_france", flag: "fr", name: "Puchar Francji", country: "Francja", cup: true, oddsApiKey: "soccer_france_coupe_de_france" },
  { id: "ned.cup", flag: "nl", name: "Puchar Holandii", country: "Holandia", cup: true },
  { id: "por.taca.portugal", flag: "pt", name: "Puchar Portugalii", country: "Portugalia", cup: true },
];

export const LEAGUE_BY_ID: Record<string, League> = Object.fromEntries(LEAGUES.map((l) => [l.id, l]));

export const DEFAULT_LEAGUES = ["eng.1", "esp.1", "ger.1", "ita.1", "fra.1", "uefa.champions", "uefa.europa", "eng.fa", "eng.league_cup", "esp.copa_del_rey", "ger.dfb_pokal", "ita.coppa_italia", "fra.coupe_de_france"];

export function isLeague(id: string): boolean {
  return id in LEAGUE_BY_ID;
}

export function flagUrl(code: string): string {
  return `https://flagcdn.com/w40/${code}.png`;
}

const ROUNDS: [RegExp, string][] = [
  [/^final$/, "Finał"], [/^semi-?finals?$/, "Półfinał"], [/^quarter-?finals?$/, "Ćwierćfinał"],
  [/^(round|rd)-of-(\d+)$/, "1/$ finału"], [/^(first|1st)-round$/, "1. runda"], [/^(second|2nd)-round$/, "2. runda"], [/^(third|3rd)-round$/, "3. runda"],
  [/^(fourth|4th)-round$/, "4. runda"], [/^(fifth|5th)-round$/, "5. runda"], [/^(sixth|6th)-round$/, "6. runda"], [/^(seventh|7th)-round$/, "7. runda"], [/^(eighth|8th)-round$/, "8. runda"],
  [/preliminary|qualifying/, "Runda wstępna"],
];
/** Nazwa rundy pucharu po polsku (ESPN: "round-of-16" → "1/8 finału"). */
export function roundName(slug: unknown): string | null {
  const s = String(slug ?? "").toLowerCase();
  for (const [re, name] of ROUNDS) { const m = s.match(re); if (m) return name.replace("$", String(Number(m[2]) / 2)); }
  return null;
}
