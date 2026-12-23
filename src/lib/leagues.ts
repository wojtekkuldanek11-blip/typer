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
  /** superpuchar: jeden mecz albo miniturniej raz w roku */
  superCup?: boolean;
  /** dostępna w „Typach sezonu”: każdy z każdym dwa razy, więc wiadomo, kiedy koniec */
  season?: boolean;
  /** dział na listach; bez tego „Ligi” albo dział pucharowy */
  group?: "Niższe ligi" | "Reszta świata" | "Reprezentacje";
  /** kod flagi (flagcdn.com) */
  flag: string;
};

export const LEAGUES: League[] = [
  { id: "eng.1", flag: "gb-eng", name: "Premier League", country: "Anglia", season: true, oddsApiKey: "soccer_epl" },
  { id: "esp.1", flag: "es", name: "LaLiga", country: "Hiszpania", season: true, oddsApiKey: "soccer_spain_la_liga" },
  { id: "ger.1", flag: "de", name: "Bundesliga", country: "Niemcy", season: true, oddsApiKey: "soccer_germany_bundesliga" },
  { id: "ita.1", flag: "it", name: "Serie A", country: "Włochy", season: true, oddsApiKey: "soccer_italy_serie_a" },
  { id: "fra.1", flag: "fr", name: "Ligue 1", country: "Francja", season: true, oddsApiKey: "soccer_france_ligue_one" },
  { id: "uefa.champions", flag: "eu", name: "Liga Mistrzów", country: "Europa", oddsApiKey: "soccer_uefa_champs_league" },
  { id: "uefa.europa", flag: "eu", name: "Liga Europy", country: "Europa", oddsApiKey: "soccer_uefa_europa_league" },
  { id: "uefa.europa.conf", flag: "eu", name: "Liga Konferencji", country: "Europa", oddsApiKey: "soccer_uefa_europa_conference_league" },
  { id: "eng.2", flag: "gb-eng", name: "Championship", country: "Anglia", group: "Niższe ligi", oddsApiKey: "soccer_efl_champ" },
  { id: "ned.1", flag: "nl", name: "Eredivisie", country: "Holandia", season: true, oddsApiKey: "soccer_netherlands_eredivisie" },
  { id: "por.1", flag: "pt", name: "Liga Portugal", country: "Portugalia", season: true, oddsApiKey: "soccer_portugal_primeira_liga" },
  { id: "ksa.1", flag: "sa", name: "Liga saudyjska", country: "Arabia Saudyjska", season: true },
  { id: "tur.1", flag: "tr", name: "Süper Lig", country: "Turcja", season: true, oddsApiKey: "soccer_turkey_super_league" },
  { id: "gre.1", flag: "gr", name: "Liga grecka", country: "Grecja", oddsApiKey: "soccer_greece_super_league" },
  { id: "bel.1", flag: "be", name: "Liga belgijska", country: "Belgia", oddsApiKey: "soccer_belgium_first_div" },
  { id: "sco.1", flag: "gb-sct", name: "Liga szkocka", country: "Szkocja", oddsApiKey: "soccer_spl" },
  { id: "aut.1", flag: "at", name: "Bundesliga austriacka", country: "Austria", oddsApiKey: "soccer_austria_bundesliga" },
  { id: "den.1", flag: "dk", name: "Liga duńska", country: "Dania", oddsApiKey: "soccer_denmark_superliga" },
  { id: "swe.1", flag: "se", name: "Allsvenskan", country: "Szwecja", oddsApiKey: "soccer_sweden_allsvenskan" },
  { id: "nor.1", flag: "no", name: "Eliteserien", country: "Norwegia", oddsApiKey: "soccer_norway_eliteserien" },
  { id: "esp.2", flag: "es", name: "LaLiga 2", country: "Hiszpania", group: "Niższe ligi", oddsApiKey: "soccer_spain_segunda_division" },
  { id: "ger.2", flag: "de", name: "2. Bundesliga", country: "Niemcy", group: "Niższe ligi", oddsApiKey: "soccer_germany_bundesliga2" },
  { id: "ita.2", flag: "it", name: "Serie B", country: "Włochy", group: "Niższe ligi", oddsApiKey: "soccer_italy_serie_b" },
  { id: "fra.2", flag: "fr", name: "Ligue 2", country: "Francja", group: "Niższe ligi", oddsApiKey: "soccer_france_ligue_two" },
  { id: "eng.3", flag: "gb-eng", name: "League One", country: "Anglia", group: "Niższe ligi", oddsApiKey: "soccer_england_league1" },
  { id: "eng.4", flag: "gb-eng", name: "League Two", country: "Anglia", group: "Niższe ligi", oddsApiKey: "soccer_england_league2" },
  { id: "usa.1", flag: "us", name: "MLS", country: "USA", group: "Reszta świata", oddsApiKey: "soccer_usa_mls" },
  { id: "mex.1", flag: "mx", name: "Liga MX", country: "Meksyk", group: "Reszta świata", oddsApiKey: "soccer_mexico_ligamx" },
  { id: "bra.1", flag: "br", name: "Brasileirão", country: "Brazylia", group: "Reszta świata", oddsApiKey: "soccer_brazil_campeonato" },
  { id: "arg.1", flag: "ar", name: "Liga argentyńska", country: "Argentyna", group: "Reszta świata", oddsApiKey: "soccer_argentina_primera_division" },
  { id: "conmebol.libertadores", flag: "un", name: "Copa Libertadores", country: "Ameryka Południowa", group: "Reszta świata", oddsApiKey: "soccer_conmebol_copa_libertadores" },
  { id: "conmebol.sudamericana", flag: "un", name: "Copa Sudamericana", country: "Ameryka Południowa", group: "Reszta świata", oddsApiKey: "soccer_conmebol_copa_sudamericana" },
  { id: "concacaf.champions", flag: "un", name: "Liga Mistrzów CONCACAF", country: "Ameryka Północna", group: "Reszta świata" },
  { id: "afc.champions", flag: "un", name: "Azjatycka Liga Mistrzów", country: "Azja", group: "Reszta świata" },
  { id: "caf.champions", flag: "un", name: "Afrykańska Liga Mistrzów", country: "Afryka", group: "Reszta świata" },
  { id: "jpn.1", flag: "jp", name: "J1 League", country: "Japonia", group: "Reszta świata", oddsApiKey: "soccer_japan_j_league" },
  { id: "aus.1", flag: "au", name: "A-League", country: "Australia", group: "Reszta świata", oddsApiKey: "soccer_australia_aleague" },
  { id: "chn.1", flag: "cn", name: "Liga chińska", country: "Chiny", group: "Reszta świata", oddsApiKey: "soccer_china_superleague" },
  { id: "col.1", flag: "co", name: "Liga kolumbijska", country: "Kolumbia", group: "Reszta świata" },
  { id: "chi.1", flag: "cl", name: "Liga chilijska", country: "Chile", group: "Reszta świata", oddsApiKey: "soccer_chile_campeonato" },
  { id: "rsa.1", flag: "za", name: "Liga RPA", country: "RPA", group: "Reszta świata" },
  { id: "uefa.nations", flag: "eu", name: "Liga Narodów", country: "Reprezentacje", group: "Reprezentacje", oddsApiKey: "soccer_uefa_nations_league" },
  { id: "uefa.euroq", flag: "eu", name: "Eliminacje Euro", country: "Reprezentacje", group: "Reprezentacje" },
  { id: "fifa.friendly", flag: "un", name: "Mecze towarzyskie", country: "Reprezentacje", group: "Reprezentacje" },
  { id: "afc.asian.cup", flag: "un", name: "Puchar Azji", country: "Reprezentacje", group: "Reprezentacje" },
  { id: "caf.nations", flag: "un", name: "Puchar Narodów Afryki", country: "Reprezentacje", group: "Reprezentacje" },
  { id: "eng.fa", flag: "gb-eng", name: "FA Cup", country: "Anglia", cup: true, oddsApiKey: "soccer_fa_cup" },
  { id: "eng.league_cup", flag: "gb-eng", name: "Carabao Cup", country: "Anglia", cup: true, oddsApiKey: "soccer_england_efl_cup" },
  { id: "esp.copa_del_rey", flag: "es", name: "Puchar Króla", country: "Hiszpania", cup: true, oddsApiKey: "soccer_spain_copa_del_rey" },
  { id: "ger.dfb_pokal", flag: "de", name: "Puchar Niemiec", country: "Niemcy", cup: true, oddsApiKey: "soccer_germany_dfb_pokal" },
  { id: "ita.coppa_italia", flag: "it", name: "Puchar Włoch", country: "Włochy", cup: true, oddsApiKey: "soccer_italy_coppa_italia" },
  { id: "fra.coupe_de_france", flag: "fr", name: "Puchar Francji", country: "Francja", cup: true, oddsApiKey: "soccer_france_coupe_de_france" },
  { id: "ned.cup", flag: "nl", name: "Puchar Holandii", country: "Holandia", cup: true },
  { id: "por.taca.portugal", flag: "pt", name: "Puchar Portugalii", country: "Portugalia", cup: true },
  { id: "ksa.kings.cup", flag: "sa", name: "Saudyjski Puchar Króla", country: "Arabia Saudyjska", cup: true },
  { id: "sco.tennents", flag: "gb-sct", name: "Puchar Szkocji", country: "Szkocja", cup: true },
  { id: "sco.cis", flag: "gb-sct", name: "Puchar Ligi Szkockiej", country: "Szkocja", cup: true },
  { id: "usa.open", flag: "us", name: "US Open Cup", country: "USA", cup: true },
  { id: "bra.copa_do_brazil", flag: "br", name: "Puchar Brazylii", country: "Brazylia", cup: true },
  { id: "arg.copa", flag: "ar", name: "Puchar Argentyny", country: "Argentyna", cup: true },
  { id: "ita.super_cup", flag: "it", name: "Superpuchar Włoch", country: "Włochy", cup: true, superCup: true },
  { id: "esp.super_cup", flag: "es", name: "Superpuchar Hiszpanii", country: "Hiszpania", cup: true, superCup: true },
  { id: "eng.charity", flag: "gb-eng", name: "Tarcza Wspólnoty", country: "Anglia", cup: true, superCup: true },
  { id: "ger.super_cup", flag: "de", name: "Superpuchar Niemiec", country: "Niemcy", cup: true, superCup: true },
  { id: "fra.super_cup", flag: "fr", name: "Superpuchar Francji", country: "Francja", cup: true, superCup: true },
  { id: "ned.supercup", flag: "nl", name: "Superpuchar Holandii", country: "Holandia", cup: true, superCup: true },
  { id: "uefa.super_cup", flag: "eu", name: "Superpuchar Europy", country: "Europa", cup: true, superCup: true },
];

export const LEAGUE_BY_ID: Record<string, League> = Object.fromEntries(LEAGUES.map((l) => [l.id, l]));

/** Najważniejsze rozgrywki: z nich są „Hity tygodnia” i mecz dnia. */
export const TOP_LEAGUES = ["eng.1", "esp.1", "ger.1", "ita.1", "fra.1", "uefa.champions", "uefa.europa", "ksa.1", "eng.fa", "eng.league_cup", "esp.copa_del_rey", "ger.dfb_pokal", "ita.coppa_italia", "fra.coupe_de_france", "ita.super_cup", "esp.super_cup", "eng.charity", "ger.super_cup", "fra.super_cup", "uefa.super_cup", "ksa.kings.cup"];

/** Dodane 23.12.2026 i od razu włączone; pozostałe nowe rozgrywki włącza się w Ustawieniach. */
export const ADDED_LEAGUES = ["tur.1", "gre.1", "usa.1", "bel.1", "sco.1", "aut.1", "esp.2", "ger.2", "ita.2", "uefa.nations", "uefa.euroq", "afc.asian.cup", "sco.tennents", "sco.cis"];
export const DEFAULT_LEAGUES = [...TOP_LEAGUES, ...ADDED_LEAGUES];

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

export const LEAGUE_GROUPS = ["Ligi", "Niższe ligi", "Puchary krajowe", "Superpuchary", "Reprezentacje", "Reszta świata"] as const;
/** Do której grupy na listach należą rozgrywki. */
export function leagueGroup(id: string): (typeof LEAGUE_GROUPS)[number] {
  const l = LEAGUE_BY_ID[id];
  return l?.group ?? (l?.superCup ? "Superpuchary" : l?.cup ? "Puchary krajowe" : "Ligi");
}
