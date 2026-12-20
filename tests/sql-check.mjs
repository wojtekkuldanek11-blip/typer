import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
const db = new PGlite();
const q = async (sql, p) => (await db.query(sql, p)).rows;
// Minimalna atrapa tego, co Supabase ma wbudowane
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
`);
let schema = readFileSync("supabase/schema.sql", "utf8").replace("create extension if not exists pgcrypto;", "");
await db.exec(schema);
await db.exec(schema); // drugie uruchomienie – skrypt ma być idempotentny
const U = "11111111-1111-1111-1111-111111111111";
await q(`insert into auth.users(id,email) values ($1,'ja@test.pl')`, [U]);
const bal = async () => Number((await q(`select balance from profiles where id=$1`, [U]))[0].balance);
console.log("saldo startowe", await bal());

const sel = (event, odds, extra = {}) => ({ event_id: event, league: "eng.1", league_name: "Premier League", home: "A", away: "B", home_logo: null, away_logo: null,
  kickoff: new Date(Date.now() + 86400e3).toISOString(), market: "1X2", market_key: "1X2", market_label: "Wynik", pick: "1", pick_label: "A", line: null, player_id: null, player_name: null, stat: null, odds, source: "DraftKings (ESPN)", ...extra });

// pojedynczy 100 @ 2.00 -> wygrana 200
const b1 = (await q(`select place_bet($1,100,$2::jsonb) id`, [U, JSON.stringify([sel("1", 2)])]))[0].id;
console.log("po postawieniu 100:", await bal());
const s1 = (await q(`select id from bet_selections where bet_id=$1`, [b1]))[0].id;
console.log("rozliczenie:", (await q(`select settle_selections($1,$2::jsonb) r`, [b1, JSON.stringify([{ id: s1, status: "won", note: "2:1" }])]))[0].r, "saldo:", await bal());

// AKO 50 @ 2.0 x 1.5: jeden wygrany, drugi zwrot -> wypłata 50*2.0 = 100
const b2 = (await q(`select place_bet($1,50,$2::jsonb) id`, [U, JSON.stringify([sel("2", 2), sel("3", 1.5)])]))[0].id;
const s2 = (await q(`select id from bet_selections where bet_id=$1 order by odds desc`, [b2])).map((r) => r.id);
console.log("AKO częściowo:", (await q(`select settle_selections($1,$2::jsonb) r`, [b2, JSON.stringify([{ id: s2[0], status: "won", note: "" }])]))[0].r);
console.log("AKO koniec:", (await q(`select settle_selections($1,$2::jsonb) r`, [b2, JSON.stringify([{ id: s2[1], status: "void", note: "" }])]))[0].r, "wypłata", (await q(`select payout from bets where id=$1`, [b2]))[0].payout, "saldo:", await bal());

// przegrany
const b3 = (await q(`select place_bet($1,30,$2::jsonb) id`, [U, JSON.stringify([sel("4", 3)])]))[0].id;
const s3 = (await q(`select id from bet_selections where bet_id=$1`, [b3]))[0].id;
console.log("przegrany:", (await q(`select settle_selections($1,$2::jsonb) r`, [b3, JSON.stringify([{ id: s3, status: "lost", note: "0:1" }])]))[0].r, "saldo:", await bal());
console.log("ponowne rozliczenie tego samego:", (await q(`select settle_selections($1,'[]'::jsonb) r`, [b3]))[0].r);

// anulowanie
const b4 = (await q(`select place_bet($1,20,$2::jsonb) id`, [U, JSON.stringify([sel("5", 1.8)])]))[0].id;
await q(`select cancel_bet($1,$2)`, [U, b4]);
console.log("anulowany:", (await q(`select status from bets where id=$1`, [b4]))[0].status, "saldo:", await bal());

// błędy
for (const [name, sql, p] of [
  ["za mało środków", `select place_bet($1,999999,$2::jsonb)`, [U, JSON.stringify([sel("6", 2)])]],
  ["dwa typy z jednego meczu", `select place_bet($1,10,$2::jsonb)`, [U, JSON.stringify([sel("7", 2), sel("7", 3, { pick: "2" })])]],
  ["ujemne saldo", `select wallet_adjust($1,-999999,'x')`, [U]],
]) {
  try { await q(sql, p); console.log("BŁĄD: przeszło", name); } catch (e) { console.log("odrzucono:", name, "->", e.message); }
}
console.log("doładowanie:", Number((await q(`select wallet_adjust($1,500,'test') b`, [U]))[0].b));

// RLS: użytkownik nie może sam zmienić salda ani wywołać place_bet
await db.exec(`grant usage on schema public to authenticated; grant select on all tables in schema public to authenticated;`);
await db.exec(`set role authenticated; select set_config('test.uid','${U}',false);`);
console.log("RLS – widzi swoje kupony:", (await q(`select count(*) c from bets`))[0].c);
for (const [name, sql] of [["zmiana salda", `update profiles set balance=1e9`], ["place_bet z przeglądarki", `select place_bet('${U}',1,'[]'::jsonb)`]]) {
  try { await q(sql); console.log("BŁĄD: przeszło", name); } catch (e) { console.log("zablokowano:", name, "->", e.message); }
}
await db.exec(`reset role;`);
await q(`select reset_account($1, 10000)`, [U]);
console.log("po resecie:", await bal(), "kupony:", (await q(`select count(*) c from bets`))[0].c, "tx:", (await q(`select count(*) c from transactions`))[0].c);
console.log("historia salda spójna:", JSON.stringify(await q(`select type, amount, balance_after from transactions order by created_at`)));
