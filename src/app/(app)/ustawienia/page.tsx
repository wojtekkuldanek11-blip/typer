"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/providers";
import { PageHeader, TeamLogo } from "@/components/ui";
import { FavStar } from "@/components/search";
import { playSound, unlockSound } from "@/lib/sound";
import { PushSettings } from "@/components/push-settings";
import { LEAGUES, LEAGUE_GROUPS, leagueGroup } from "@/lib/leagues";
import { postJson, usePoll } from "@/lib/hooks";
import { ago, fmtDateTime } from "@/lib/format";
import type { UserSettings } from "@/lib/settings";
import { supabaseBrowser } from "@/lib/supabase/client";

type Status = {
  oddsApi: { enabled: boolean; remaining?: number | null; used?: number | null; at?: string; cacheMinutes: number };
  cron: { configured: boolean; lastRun?: string | null };
  serviceRole: boolean;
};

export default function SettingsPage() {
  const router = useRouter();
  const { settings, saveSettings, email, toast, refresh, bump } = useApp();
  const [s, setS] = useState<UserSettings>(settings);
  const [confirm, setConfirm] = useState("");
  const status = usePoll<Status>("/api/status", 0);
  useEffect(() => setS(settings), [settings]);

  const toggle = (key: "leagues" | "oddsApiLeagues", id: string) =>
    setS((x) => ({ ...x, [key]: x[key].includes(id) ? x[key].filter((l) => l !== id) : [...x[key], id] }));

  const reset = async () => {
    const res = await postJson("/api/account/reset", { confirm });
    if (!res.ok) return toast(res.data.error ?? "Nie udało się", "err");
    setConfirm("");
    toast("Konto wyzerowane", "ok");
    await refresh();
    bump();
  };

  const logout = async () => {
    await supabaseBrowser().auth.signOut();
    router.replace("/login");
  };

  const st = status.data;

  return (
    <>
      <PageHeader title="Ustawienia" right={<button className="btn-primary" onClick={() => saveSettings(s)}>Zapisz zmiany</button>} />

      <div className="grid gap-4 xl:grid-cols-2">
        <PushSettings s={s} setS={setS} />
        <section className="card card-pad">
          <h2 className="section-title">Ulubione drużyny</h2>
          <p className="mb-3 mt-1 text-xs text-mute">Dodasz je gwiazdką w wyszukiwarce albo na stronie drużyny. Gwiazdka zapisuje się od razu.</p>
          {settings.favorites.length ? <ul className="space-y-1">{settings.favorites.map((t) => <li key={t.id} className="flex items-center gap-3 rounded-xl bg-panel2/50 pl-3"><TeamLogo src={t.logo} size={26} /><span className="min-w-0 flex-1 truncate text-sm font-bold">{t.name}</span><FavStar team={t} /></li>)}</ul> : <p className="text-sm text-mute">Nie masz jeszcze ulubionych.</p>}
        </section>
        <section className="card card-pad">
          <h2 className="section-title">Ligi i puchary</h2>
          <p className="mb-3 mt-1 text-xs text-mute">Mecze z tych rozgrywek pojawiają się w aplikacji.</p>
          {LEAGUE_GROUPS.map((group) => (
          <div key={group}>
          {(() => {
            const ids = LEAGUES.filter((l) => leagueGroup(l.id) === group).map((l) => l.id), all = ids.every((id) => s.leagues.includes(id));
            return <div className="mb-2 mt-5 flex items-center justify-between"><h3 className="text-sm font-semibold">{group}</h3><button type="button" className="min-h-[36px] px-2 text-xs font-semibold text-accent" onClick={() => setS({ ...s, leagues: all ? s.leagues.filter((x) => !ids.includes(x)) : [...new Set([...s.leagues, ...ids])] })}>{all ? "Wyłącz wszystkie" : "Włącz wszystkie"}</button></div>;
          })()}
          <div className="grid gap-2 sm:grid-cols-2">
            {LEAGUES.filter((l) => leagueGroup(l.id) === group).map((l) => (
              <label key={l.id} className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-lg border border-line bg-panel2/40 px-3">
                <input type="checkbox" className="h-4 w-4 accent-[#76e11f]" checked={s.leagues.includes(l.id)} onChange={() => toggle("leagues", l.id)} />
                <span className="text-sm">{l.name}</span>
                <span className="ml-auto text-xs text-mute">{l.country}</span>
              </label>
            ))}
          </div>
          </div>
          ))}
        </section>

        <section className="card card-pad">
          <h2 className="section-title">Kursy z The Odds API</h2>
          <p className="mb-3 mt-1 text-xs text-mute">
            Opcjonalne. Dla meczów, których nie wycenia DraftKings, aplikacja może pobrać prawdziwe kursy europejskich bukmacherów z The Odds API.
            Każde pobranie ligi kosztuje 2 kredyty (darmowy plan: 500/mies.). Kursy są trzymane w pamięci przez {st?.oddsApi.cacheMinutes ?? 360} min.
          </p>
          <div className="mb-3 rounded-lg bg-panel2/60 px-3 py-2.5 text-sm">
            {!st ? "Sprawdzam…" : st.oddsApi.enabled ? (
              <>Klucz API: <b className="text-win">aktywny</b>{st.oddsApi.remaining !== undefined && st.oddsApi.remaining !== null ? <> · pozostało kredytów: <b className="num">{st.oddsApi.remaining}</b></> : null}{st.oddsApi.at ? <span className="text-mute"> · ostatnie pobranie {fmtDateTime(st.oddsApi.at)}</span> : null}</>
            ) : <>Klucz API: <b className="text-warn">brak</b> – dodaj <code>ODDS_API_KEY</code> do <code>.env.local</code> (instrukcja w README).</>}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {LEAGUES.filter((l) => l.oddsApiKey).map((l) => (
              <label key={l.id} className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-lg border border-line bg-panel2/40 px-3">
                <input type="checkbox" className="h-4 w-4 accent-[#76e11f]" checked={s.oddsApiLeagues.includes(l.id)} onChange={() => toggle("oddsApiLeagues", l.id)} />
                <span className="text-sm">{l.name}</span>
              </label>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-mute">Wystarczy zaznaczyć ligi bez kursów DraftKings. Dla pozostałych The Odds API jest używane tylko wtedy, gdy DraftKings nie poda kursu.</p>
        </section>

        <section className="card card-pad">
          <h2 className="section-title mb-3 ">Wyświetlanie</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="s-refresh">Odświeżanie LIVE</label>
              <select id="s-refresh" className="input" value={s.refreshSeconds} onChange={(e) => setS({ ...s, refreshSeconds: Number(e.target.value) })}>
                {[10, 15, 20, 30, 60].map((v) => <option key={v} value={v}>co {v} s</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="s-start">Saldo startowe po resecie</label>
              <input id="s-start" inputMode="numeric" className="input num" value={s.startBalance} onChange={(e) => setS({ ...s, startBalance: Number(e.target.value.replace(/\D/g, "")) || 0 })} />
            </div>
          </div>
          <label className="mt-4 flex min-h-[52px] cursor-pointer items-center gap-3 border-b border-line pb-3">
            <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">Dźwięki</span><span className="block text-xs text-mute">krótki sygnał przy golu i wygranym kuponie, gdy aplikacja jest otwarta</span></span>
            <button type="button" className="chip" onClick={() => { unlockSound(); setTimeout(() => playSound("goal"), 60); }}>Posłuchaj</button>
            <input type="checkbox" role="switch" className="switch" checked={s.sounds} onChange={(e) => setS({ ...s, sounds: e.target.checked })} />
          </label>
          <label className="mt-4 flex min-h-[44px] cursor-pointer items-center gap-3">
            <input type="checkbox" className="h-4 w-4 accent-[#76e11f]" checked={s.showDerived} onChange={(e) => setS({ ...s, showDerived: e.target.checked })} />
            <span className="text-sm">Pokazuj rynki z kursem wyliczonym (podwójna szansa, dokładny wynik, wynik 2. połowy…) – liczone z prawdziwych kursów bukmachera</span>
          </label>
          <label className="flex min-h-[44px] cursor-pointer items-center gap-3">
            <input type="checkbox" className="h-4 w-4 accent-[#76e11f]" checked={s.onlyWithOdds} onChange={(e) => setS({ ...s, onlyWithOdds: e.target.checked })} />
            <span className="text-sm">Na liście nadchodzących pokazuj tylko mecze z kursami</span>
          </label>
        </section>

        <section className="card card-pad">
          <h2 className="section-title">Podatki i marża – jak u bukmachera</h2>
          <p className="mb-3 mt-1 text-xs text-mute">Domyślnie jak u legalnego bukmachera w Polsce: 12% podatku od gier potrącane od stawki oraz 10% podatku od całej wygranej, gdy jednorazowa wygrana przekracza 2280 zł. Zmiany dotyczą nowych kuponów.</p>
          <div className="mb-3 flex flex-wrap gap-2">
            <button className="chip" onClick={() => setS({ ...s, stakeTax: 0.12, winTaxRate: 0.1, winTaxThreshold: 2280 })}>Jak w Polsce</button>
            <button className="chip" onClick={() => setS({ ...s, stakeTax: 0, winTaxRate: 0.1, winTaxThreshold: 2280 })}>Gra bez podatku od stawki</button>
            <button className="chip" onClick={() => setS({ ...s, stakeTax: 0, winTaxRate: 0, sgpMargin: 0 })}>Bez podatków i marży</button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Pct id="s-stake-tax" label="Podatek od gier (od stawki)" value={s.stakeTax} max={50} onChange={(v) => setS({ ...s, stakeTax: v })} />
            <Pct id="s-win-tax" label="Podatek od wygranej" value={s.winTaxRate} max={50} onChange={(v) => setS({ ...s, winTaxRate: v })} />
            <div>
              <label className="label" htmlFor="s-threshold">Próg podatku od wygranej (zł)</label>
              <input id="s-threshold" inputMode="decimal" className="input num" value={s.winTaxThreshold} onChange={(e) => setS({ ...s, winTaxThreshold: Number(e.target.value.replace(",", ".").replace(/[^\d.]/g, "")) || 0 })} />
            </div>
            <Pct id="s-sgp" label="Marża kreatora (za każdy typ ponad pierwszy)" value={s.sgpMargin} max={25} onChange={(v) => setS({ ...s, sgpMargin: v })} />
          </div>
          <p className="mt-3 text-[11px] text-mute">Marża kreatora obniża kurs typów z jednego meczu, tak jak robią to bukmacherzy w „bet builderze”. Wartość domyślna 4% to przybliżenie – każdy bukmacher ma własną.</p>
        </section>

        <section className="card card-pad">
          <h2 className="section-title mb-3 ">Rozliczanie i konto</h2>
          <ul className="space-y-2 text-sm">
            <li>Rozliczanie przy otwartej aplikacji: <b className="text-win">co 45 s</b></li>
            <li>Rozliczanie w tle (cron): {st ? (!st.cron.configured ? <b className="text-warn">brak CRON_SECRET</b> : !st.cron.lastRun ? <b className="text-warn">jeszcze ani razu nie zadziałało</b> : <b className={Date.now() - Date.parse(st.cron.lastRun) < 15 * 60_000 ? "text-win" : "text-warn"}>ostatnio {ago(st.cron.lastRun)}</b>) : "…"}</li>
            <li>Klucz serwera Supabase: {st ? (st.serviceRole ? <b className="text-win">jest</b> : <b className="text-loss">brak SUPABASE_SERVICE_ROLE_KEY</b>) : "…"}</li>
            <li className="text-mute">Zalogowany: {email}</li>
          </ul>
          <button className="btn-ghost mt-4" onClick={logout}>Wyloguj</button>

          <div className="mt-6 rounded-lg border border-loss/30 p-4">
            <h3 className="text-sm font-semibold text-loss">Wyzeruj konto</h3>
            <p className="mt-1 text-xs text-mute">Usuwa wszystkie kupony i historię transakcji, saldo wraca do {s.startBalance.toLocaleString("pl-PL")} monet. Tego nie da się cofnąć. Wpisz RESET, aby potwierdzić.</p>
            <div className="mt-3 flex gap-2">
              <input className="input" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="RESET" aria-label="Potwierdzenie resetu" />
              <button className="btn-danger" disabled={confirm !== "RESET"} onClick={reset}>Wyzeruj</button>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}

function Pct({ id, label, value, max, onChange }: { id: string; label: string; value: number; max: number; onChange: (v: number) => void }) {
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <div className="relative">
        <input id={id} inputMode="decimal" className="input num pr-8" value={Math.round(value * 1000) / 10}
          onChange={(e) => { const n = Number(e.target.value.replace(",", ".")); if (Number.isFinite(n) && n >= 0 && n <= max) onChange(n / 100); }} />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-mute">%</span>
      </div>
    </div>
  );
}
