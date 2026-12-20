# Architektura

```
Przeglądarka (React, Tailwind)
   │  odczyt własnych danych: Supabase (RLS)        ┌──────────────────────────┐
   │  zapis (kupon, portfel, reset): /api/*  ──────▶│ Next.js – serwer (route) │
   │  mecze/kursy: /api/events, /api/match            │  • walidacja (zod)       │
   ▼                                                  │  • ponowne sprawdzenie   │
Supabase Auth (logowanie e-mail)                      │    kursów u źródła       │
                                                      │  • rozliczanie           │
                                                      └─────┬──────────┬────────┘
                                   service_role (RPC)       │          │ fetch (cache)
                                                      ┌─────▼───┐  ┌───▼─────────────────────────┐
                                                      │Postgres │  │ ESPN site API (mecze, LIVE) │
                                                      │Supabase │  │ ESPN core API (DraftKings)  │
                                                      └─────────┘  │ The Odds API (Ekstraklasa)  │
                                                                   └─────────────────────────────┘
```

## Moduły (`src/lib`)
| Plik | Rola |
|---|---|
| `espn.ts` | pobieranie i normalizacja meczów, szczegółów (przebieg, statystyki, składy), kursów DraftKings i props |
| `oddsapi.ts` | The Odds API: cache w tabeli `odds_cache`, dopasowanie meczów po czasie i nazwach drużyn |
| `markets.ts` | budowa rynków zakładów z prawdziwych kursów (tylko te, które umiemy rozliczyć) |
| `grading.ts` | czysta logika rozliczania jednego typu (testowana) |
| `settle.ts` | rozliczanie oczekujących kuponów → funkcja SQL `settle_selections` |
| `bets.ts` | stawianie kuponu: walidacja, ponowne sprawdzenie kursów, `place_bet` |
| `service.ts` | listy meczów, pakiet meczu (zdarzenie + szczegóły + rynki) |
| `analytics.ts` | statystyki: zysk, ROI, skuteczność, seria salda, grupowania |

## Baza danych (`supabase/schema.sql`)
- `profiles` – saldo (`check balance >= 0`), ustawienia (jsonb)
- `bets` – kupon: rodzaj, stawka, kurs łączny, możliwy zwrot, status (`pending/won/lost/void/cancelled`), wypłata
- `bet_selections` – typy na kuponie z pełnym opisem meczu, rynku, kursu i źródła kursu oraz statusem i notatką z rozliczenia
- `transactions` – każda zmiana salda z `balance_after` (z tego rysowany jest wykres salda)
- `odds_cache` – cache odpowiedzi The Odds API (oszczędza kredyty)

Funkcje transakcyjne (`security definer`, tylko `service_role`): `place_bet`, `settle_selections`, `cancel_bet`, `wallet_adjust`, `reset_account`. Blokada wiersza profilu (`for update`) chroni przed podwójnym wydaniem salda.

## Interfejs
Ciemny motyw: grafit `#0b0c0e`/`#131518`, biel `#e9ebee`, zielony akcent `#3ecf8e`. Inter + JetBrains Mono dla liczb.
Sidebar na komputerze, dolna nawigacja i wysuwany kupon na telefonie. Zakładki: Dashboard, Mecze, LIVE, Kupony, Historia, Statystyki, Portfel, Ustawienia, plus strona meczu (zakłady, przebieg, statystyki, składy).

## Odświeżanie i uczciwość danych
- Listy LIVE odświeżają się co 10–60 s (ustawienie). Każdy widok pokazuje czas ostatniej **udanej** aktualizacji. Przy błędzie wyświetla ostrzeżenie zamiast udawać świeże dane.
- Cache serwera: dzisiejsze mecze 15 s, przyszłe 2 min, kalendarz lig 6 h, propsy DraftKings 2 min, The Odds API 6 h (konfigurowalne).

## Znane ograniczenia
- ESPN i DraftKings przez ESPN to publiczne, nieoficjalne źródła: mogą zmienić format albo chwilowo nie odpowiadać. Obsługa błędów pokazuje to w interfejsie.
- Kolejność odpowiedzi „Obie drużyny strzelą” w danych DraftKings (Tak, Nie) wynika z obserwacji, bo pozycje nie mają etykiet.
- Rozliczenie 1X2 po dogrywce liczy gole z minut ≤ 90 na podstawie przebiegu meczu.
