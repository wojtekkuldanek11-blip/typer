# Mój Typer

Prywatna aplikacja do **wirtualnego** typowania meczów piłkarskich. Mecze, wyniki na żywo, składy, statystyki i **kursy są prawdziwe**. Pieniądze są wirtualne (monety), więc nic nie da się wymienić na prawdziwą gotówkę.

Stack: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Supabase (Postgres + logowanie), Recharts.

---

## Uruchomienie krok po kroku (ok. 15 minut)

### 1. Zainstaluj Node.js
Pobierz wersję **LTS** (20 lub nowszą) z https://nodejs.org i zainstaluj.

### 2. Załóż darmowy projekt Supabase
1. Wejdź na https://supabase.com → **Start your project** → zaloguj się → **New project**.
2. Nadaj nazwę (np. `moj-typer`), ustaw hasło do bazy, wybierz region **Frankfurt (eu-central-1)**.
3. Gdy projekt się utworzy: **SQL Editor** → **New query** → wklej całą zawartość pliku `supabase/schema.sql` → **Run**.
4. **Authentication → Providers → Email**: wyłącz **Confirm email**. Bez tego trzeba klikać link aktywacyjny z maila.

### 3. (Opcjonalnie, ale potrzebne dla Ekstraklasy) Klucz The Odds API
1. Wejdź na https://the-odds-api.com → **Get API key** → plan **Starter (free)**.
2. Klucz przyjdzie mailem.

### 4. Konfiguracja
W folderze projektu skopiuj `.env.example` jako `.env.local` i uzupełnij:

| Zmienna | Skąd |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API → Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | to samo miejsce → `anon` `public` |
| `SUPABASE_SERVICE_ROLE_KEY` | to samo miejsce → `service_role` (**tajny**, nigdy go nie udostępniaj) |
| `ODDS_API_KEY` | mail z The Odds API (może zostać puste) |
| `CRON_SECRET` | dowolny długi losowy ciąg (min. 16 znaków) |

### 5. Start
W terminalu, w folderze projektu:
```bash
npm install
npm run dev
```
Otwórz http://localhost:3000, kliknij **Załóż konto**. Na start dostajesz **10 000 monet**.

---

## Skąd są dane (i co jest prawdziwe)

| Dane | Źródło | Uwagi |
|---|---|---|
| Mecze, herby, godziny, wyniki LIVE, minuta, gole, kartki, zmiany, przebieg, statystyki drużyn i zawodników, składy | ESPN (publiczne API, bez klucza) | odświeżane co 10–60 s (ustawienie) |
| Kursy 1X2 i liczba goli | **DraftKings** (przez ESPN) | ligi top + europejskie puchary |
| Kursy: wynik 1. połowy, obie strzelą, strzelec gola, pierwszy/ostatni strzelec, 2+ gole, asysty, strzały, strzały celne, faule, spalone, obrony, czerwona kartka | **DraftKings** (przez ESPN) | zależnie od meczu |
| Kursy 1X2 i liczba goli dla lig, których nie wycenia DraftKings (np. **Ekstraklasa**) | **The Odds API** – europejscy bukmacherzy (np. Pinnacle, Unibet, Betsson) | wymaga `ODDS_API_KEY`; przy każdym zakładzie widać nazwę bukmachera |

Aplikacja **nie wymyśla kursów**. Jeśli żaden dostawca nie podaje kursu, mecz jest widoczny, ale nie da się na niego postawić. Kurs jest ponownie sprawdzany u źródła w chwili postawienia kuponu. Jeśli się zmienił, aplikacja pokazuje nowy kurs i prosi o potwierdzenie.

### Czego darmowe źródła nie dają (i alternatywy)
- **Dokładny wynik**: ani DraftKings przez ESPN, ani darmowe The Odds API nie podają tego rynku dla piłki. Alternatywy: płatne API-Football (ok. 19 USD/mies.) albo OddsPapi.
- **Powyżej 1,5 gola**: DraftKings daje jedną główną linię na mecz, zwykle 2,5 albo 3,5. Inne linie są w płatnych planach The Odds API (`alternate_totals`).
- **Zakłady na żywo**: wyłączone celowo. Kursy LIVE z darmowych źródeł są opóźnione, więc można by „przewidzieć” coś, co już się stało.
- **Kursy Ekstraklasy na strzelców**: nie ma ich w darmowych źródłach. Dostępne są 1X2 i liczba goli.

## Rozliczanie kuponów
- Typ jest rozliczany **tylko wtedy, gdy ESPN potwierdzi zakończenie meczu** (status *completed*), nigdy w trakcie.
- 1X2, liczba goli, obie strzelą i strzelcy liczą się po **90 minutach** (bez dogrywki i karnych), tak jak u bukmachera.
- Gole samobójcze nie liczą się do zakładów na strzelców.
- Zawodnik nie zagrał → **zwrot** tego typu.
- Linia równa liczbie goli (np. 3 gole przy linii 3) → **zwrot**.
- Mecz przełożony lub odwołany → **zwrot**.
- Brak danych (np. składów) przez 72 h po meczu → **zwrot**.
- Kupon AKO wygrywa, gdy wszystkie typy wygrały (zwroty liczą się jako kurs 1,00). Jeden przegrany typ oznacza przegrany kupon.
- Kupon można **anulować**, dopóki żaden mecz z niego się nie zaczął.

**Kiedy działa rozliczanie:**
- Przy otwartej aplikacji: co 45 s.
- Bez otwartej aplikacji: ustaw darmowe zadanie na https://cron-job.org, które co 5 minut woła
  `https://TWOJ-ADRES/api/cron/settle` z nagłówkiem `Authorization: Bearer <CRON_SECRET>`.
  Ten adres musi być dostępny z internetu, np. po wdrożeniu na Vercel, opisanym niżej.

## Wdrożenie w internecie (opcjonalnie, darmowo)
1. Wrzuć projekt na GitHub (prywatne repozytorium).
2. Na https://vercel.com: **Add New → Project** → wybierz repozytorium → w **Environment Variables** wpisz te same zmienne co w `.env.local` → **Deploy**.
3. Ustaw cron z poprzedniej sekcji na adres z Vercela.

## Testy
```bash
npm test          # parsowanie danych ESPN, rynki DraftKings, rozliczanie wszystkich typów
npm run test:db   # cały schemat SQL na PostgreSQL w pamięci: saldo, kupony, AKO, zwroty, anulowanie, RLS
npm run build     # kompilacja produkcyjna i sprawdzenie typów
```

## Bezpieczeństwo
- Saldo zmieniają **wyłącznie** funkcje bazy wywoływane przez serwer kluczem `service_role`. Przeglądarka nie ma do nich uprawnień (RLS + `revoke`).
- Klucze `SUPABASE_SERVICE_ROLE_KEY`, `ODDS_API_KEY` i `CRON_SECRET` są używane tylko po stronie serwera.
- Każdy widzi tylko swoje kupony i transakcje (Row Level Security).

Więcej szczegółów technicznych: `docs/ARCHITEKTURA.md`.
