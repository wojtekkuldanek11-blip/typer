-- =====================================================================
-- Mój Typer – schemat bazy danych (Supabase / PostgreSQL)
-- Uruchom całość w Supabase: SQL Editor -> New query -> wklej -> Run.
-- Skrypt można uruchomić ponownie (jest idempotentny).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Typy ----------
do $$ begin
  create type public.bet_status as enum ('pending','won','lost','void','cancelled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.selection_status as enum ('pending','won','lost','void');
exception when duplicate_object then null; end $$;

-- ---------- Profil i portfel ----------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  balance     numeric(14,2) not null default 10000 check (balance >= 0),
  settings    jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

-- ---------- Kupony ----------
create table if not exists public.bets (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references public.profiles(id) on delete cascade,
  kind              text not null check (kind in ('single','acca')),
  stake             numeric(14,2) not null check (stake > 0),
  total_odds        numeric(12,3) not null check (total_odds >= 1),
  potential_return  numeric(14,2) not null,
  status            public.bet_status not null default 'pending',
  payout            numeric(14,2) not null default 0,
  placed_at         timestamptz not null default now(),
  settled_at        timestamptz
);
create index if not exists bets_user_placed on public.bets(user_id, placed_at desc);
create index if not exists bets_pending on public.bets(status) where status = 'pending';

-- ---------- Typy na kuponie ----------
create table if not exists public.bet_selections (
  id            uuid primary key default gen_random_uuid(),
  bet_id        uuid not null references public.bets(id) on delete cascade,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  event_id      text not null,
  league        text not null,
  league_name   text not null,
  home          text not null,
  away          text not null,
  home_logo     text,
  away_logo     text,
  kickoff       timestamptz not null,
  market        text not null,      -- np. 1X2, OU, BTTS, ANY_GOAL, FIRST_GOAL, PLAYER_STAT ...
  market_key    text not null,      -- np. OU:2.5, PLAYER_STAT:goalAssists
  market_label  text not null,
  pick          text not null,      -- np. 1 / X / 2 / O / U / Y / N / id zawodnika
  pick_label    text not null,
  line          numeric(6,2),       -- linia (gole, liczba asyst, strzałów...)
  player_id     text,
  player_name   text,
  stat          text,               -- statystyka ESPN dla rynków zawodnika (np. goalAssists)
  odds          numeric(10,3) not null check (odds > 1),
  source        text not null,      -- np. "DraftKings (ESPN)" albo nazwa bukmachera z The Odds API
  status        public.selection_status not null default 'pending',
  result_note   text,
  settled_at    timestamptz
);
create index if not exists sel_bet on public.bet_selections(bet_id);
create index if not exists sel_pending_event on public.bet_selections(event_id) where status = 'pending';

-- ---------- Transakcje ----------
create table if not exists public.transactions (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles(id) on delete cascade,
  type           text not null check (type in ('deposit','withdraw','stake','payout','refund','reset')),
  amount         numeric(14,2) not null,
  balance_after  numeric(14,2) not null,
  bet_id         uuid references public.bets(id) on delete set null,
  note           text,
  created_at     timestamptz not null default now()
);
create index if not exists tx_user_created on public.transactions(user_id, created_at desc);

-- ---------- Cache kursów z płatnych/limitowanych API (tylko serwer) ----------
create table if not exists public.odds_cache (
  key         text primary key,
  data        jsonb not null,
  fetched_at  timestamptz not null default now()
);

-- =====================================================================
-- Row Level Security: każdy widzi tylko swoje dane.
-- Saldo i kupony zmieniają WYŁĄCZNIE funkcje poniżej, wołane przez serwer.
-- =====================================================================
alter table public.profiles       enable row level security;
alter table public.bets           enable row level security;
alter table public.bet_selections enable row level security;
alter table public.transactions   enable row level security;
alter table public.odds_cache     enable row level security;   -- brak polityk = brak dostępu z przeglądarki

drop policy if exists "own profile read" on public.profiles;
create policy "own profile read" on public.profiles for select using (auth.uid() = id);
drop policy if exists "own profile settings" on public.profiles;
create policy "own profile settings" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "own bets read" on public.bets;
create policy "own bets read" on public.bets for select using (auth.uid() = user_id);
drop policy if exists "own selections read" on public.bet_selections;
create policy "own selections read" on public.bet_selections for select using (auth.uid() = user_id);
drop policy if exists "own tx read" on public.transactions;
create policy "own tx read" on public.transactions for select using (auth.uid() = user_id);

-- Użytkownik może zmienić w profilu tylko ustawienia, nigdy saldo.
revoke update on public.profiles from authenticated, anon;
grant update (settings) on public.profiles to authenticated;
revoke insert, update, delete on public.bets, public.bet_selections, public.transactions from authenticated, anon;

-- =====================================================================
-- Nowy użytkownik -> profil z saldem startowym 10 000
-- =====================================================================
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id) values (new.id) on conflict do nothing;
  insert into public.transactions(user_id, type, amount, balance_after, note)
  values (new.id, 'deposit', 10000, 10000, 'Saldo startowe');
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- =====================================================================
-- Postawienie kuponu (atomowo: sprawdza saldo, pobiera stawkę, zapisuje typy)
-- Kursy są wcześniej sprawdzane przez serwer na żywych danych.
-- =====================================================================
create or replace function public.place_bet(p_user uuid, p_stake numeric, p_selections jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_balance numeric; v_bet uuid; v_odds numeric := 1; v_count int; s jsonb;
begin
  v_count := jsonb_array_length(p_selections);
  if v_count < 1 then raise exception 'Kupon jest pusty'; end if;
  if v_count > 20 then raise exception 'Maksymalnie 20 typów na kuponie'; end if;
  if p_stake is null or p_stake <= 0 then raise exception 'Nieprawidłowa stawka'; end if;
  if (select count(distinct x->>'event_id') from jsonb_array_elements(p_selections) x) <> v_count then
    raise exception 'Na kuponie AKO może być tylko jeden typ z danego meczu';
  end if;

  select balance into v_balance from profiles where id = p_user for update;
  if v_balance is null then raise exception 'Brak profilu'; end if;
  if v_balance < p_stake then raise exception 'Za mało środków'; end if;

  for s in select * from jsonb_array_elements(p_selections) loop
    v_odds := v_odds * (s->>'odds')::numeric;
  end loop;
  v_odds := round(v_odds, 3);

  insert into bets(user_id, kind, stake, total_odds, potential_return)
  values (p_user, case when v_count > 1 then 'acca' else 'single' end, p_stake, v_odds, round(p_stake * v_odds, 2))
  returning id into v_bet;

  insert into bet_selections(bet_id, user_id, event_id, league, league_name, home, away, home_logo, away_logo,
    kickoff, market, market_key, market_label, pick, pick_label, line, player_id, player_name, stat, odds, source)
  select v_bet, p_user, x->>'event_id', x->>'league', x->>'league_name', x->>'home', x->>'away',
    x->>'home_logo', x->>'away_logo', (x->>'kickoff')::timestamptz, x->>'market', x->>'market_key', x->>'market_label',
    x->>'pick', x->>'pick_label', nullif(x->>'line','')::numeric, x->>'player_id', x->>'player_name', x->>'stat',
    (x->>'odds')::numeric, x->>'source'
  from jsonb_array_elements(p_selections) x;

  update profiles set balance = balance - p_stake where id = p_user;
  insert into transactions(user_id, type, amount, balance_after, bet_id, note)
  values (p_user, 'stake', -p_stake, v_balance - p_stake, v_bet,
          case when v_count > 1 then 'Kupon AKO ('||v_count||')' else 'Kupon pojedynczy' end);
  return v_bet;
end $$;

-- =====================================================================
-- Rozliczenie typów jednego kuponu i (jeśli można) całego kuponu.
-- p_results: [{ "id": uuid, "status": "won|lost|void", "note": "..." }]
-- =====================================================================
create or replace function public.settle_selections(p_bet uuid, p_results jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_bet bets%rowtype; r jsonb; v_pending int; v_lost int; v_won int;
  v_odds numeric; v_payout numeric; v_status bet_status; v_balance numeric;
begin
  select * into v_bet from bets where id = p_bet for update;
  if v_bet.id is null or v_bet.status <> 'pending' then return 'skip'; end if;

  for r in select * from jsonb_array_elements(p_results) loop
    update bet_selections
       set status = (r->>'status')::selection_status, result_note = r->>'note', settled_at = now()
     where id = (r->>'id')::uuid and bet_id = p_bet and status = 'pending';
  end loop;

  select count(*) filter (where status = 'pending'),
         count(*) filter (where status = 'lost'),
         count(*) filter (where status = 'won')
    into v_pending, v_lost, v_won
    from bet_selections where bet_id = p_bet;

  if v_lost > 0 then
    v_status := 'lost'; v_payout := 0;
  elsif v_pending > 0 then
    return 'partial';
  else
    select coalesce(exp(sum(ln(odds))), 1) into v_odds from bet_selections where bet_id = p_bet and status = 'won';
    v_payout := round(v_bet.stake * (case when v_won = 0 then 1 else v_odds end), 2);
    v_status := case when v_won = 0 then 'void' else 'won' end;
  end if;

  update bets set status = v_status, payout = v_payout, settled_at = now() where id = p_bet;

  if v_payout > 0 then
    update profiles set balance = balance + v_payout where id = v_bet.user_id returning balance into v_balance;
    insert into transactions(user_id, type, amount, balance_after, bet_id, note)
    values (v_bet.user_id, case when v_status = 'won' then 'payout' else 'refund' end, v_payout, v_balance, p_bet,
            case when v_status = 'won' then 'Wygrana kuponu' else 'Zwrot stawki' end);
  end if;
  return v_status::text;
end $$;

-- =====================================================================
-- Anulowanie kuponu przed rozpoczęciem pierwszego meczu (zwrot stawki)
-- =====================================================================
create or replace function public.cancel_bet(p_user uuid, p_bet uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_bet bets%rowtype; v_balance numeric;
begin
  select * into v_bet from bets where id = p_bet and user_id = p_user for update;
  if v_bet.id is null then raise exception 'Nie ma takiego kuponu'; end if;
  if v_bet.status <> 'pending' then raise exception 'Można anulować tylko oczekujący kupon'; end if;
  if exists (select 1 from bet_selections where bet_id = p_bet and kickoff <= now()) then
    raise exception 'Któryś mecz z kuponu już się rozpoczął';
  end if;
  update bets set status = 'cancelled', payout = v_bet.stake, settled_at = now() where id = p_bet;
  update bet_selections set status = 'void', result_note = 'Kupon anulowany', settled_at = now() where bet_id = p_bet;
  update profiles set balance = balance + v_bet.stake where id = p_user returning balance into v_balance;
  insert into transactions(user_id, type, amount, balance_after, bet_id, note)
  values (p_user, 'refund', v_bet.stake, v_balance, p_bet, 'Anulowanie kuponu');
end $$;

-- =====================================================================
-- Ręczne dodanie / odjęcie wirtualnych środków
-- =====================================================================
create or replace function public.wallet_adjust(p_user uuid, p_amount numeric, p_note text)
returns numeric language plpgsql security definer set search_path = public as $$
declare v_balance numeric;
begin
  if p_amount = 0 or abs(p_amount) > 100000000 then raise exception 'Nieprawidłowa kwota'; end if;
  select balance into v_balance from profiles where id = p_user for update;
  if v_balance + p_amount < 0 then raise exception 'Saldo nie może być ujemne'; end if;
  update profiles set balance = balance + p_amount where id = p_user returning balance into v_balance;
  insert into transactions(user_id, type, amount, balance_after, note)
  values (p_user, case when p_amount > 0 then 'deposit' else 'withdraw' end, p_amount, v_balance,
          coalesce(nullif(p_note,''), case when p_amount > 0 then 'Doładowanie' else 'Wypłata' end));
  return v_balance;
end $$;

-- =====================================================================
-- Reset konta (kasuje kupony i historię, saldo = kwota startowa)
-- =====================================================================
create or replace function public.reset_account(p_user uuid, p_start numeric default 10000)
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from bets where user_id = p_user;
  delete from transactions where user_id = p_user;
  update profiles set balance = p_start where id = p_user;
  insert into transactions(user_id, type, amount, balance_after, note) values (p_user, 'reset', p_start, p_start, 'Reset konta');
end $$;

-- Funkcje zmieniające saldo może wołać tylko serwer (service_role), nie przeglądarka.
revoke execute on function public.place_bet(uuid, numeric, jsonb) from public, anon, authenticated;
revoke execute on function public.settle_selections(uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.cancel_bet(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.wallet_adjust(uuid, numeric, text) from public, anon, authenticated;
revoke execute on function public.reset_account(uuid, numeric) from public, anon, authenticated;
grant execute on function public.place_bet(uuid, numeric, jsonb) to service_role;
grant execute on function public.settle_selections(uuid, jsonb) to service_role;
grant execute on function public.cancel_bet(uuid, uuid) to service_role;
grant execute on function public.wallet_adjust(uuid, numeric, text) to service_role;
grant execute on function public.reset_account(uuid, numeric) to service_role;
