"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/providers";
import { PageHeader } from "@/components/ui";
import { LEAGUES } from "@/lib/leagues";
import { postJson, usePoll } from "@/lib/hooks";
import { fmtDateTime } from "@/lib/format";
import type { UserSettings } from "@/lib/settings";
import { supabaseBrowser } from "@/lib/supabase/client";

type Status = {
  oddsApi: { enabled: boolean; remaining?: number | null; used?: number | null; at?: string; cacheMinutes: number };
  cron: { configured: boolean };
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
        <section className="card card-pad">
          <h2 className="font-semibold">Ligi</h2>
          <p className="mb-3 mt-1 text-xs text-mute">Mecze z tych rozgrywek pojawiają się w aplikacji.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {LEAGUES.map((l) => (
              <label key={l.id} className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-lg border border-line bg-panel2/40 px-3">
                <input type="checkbox" className="h-4 w-4 accent-[#3ecf8e]" checked={s.leagues.includes(l.id)} onChange={() => toggle("leagues", l.id)} />
                <span className="text-sm">{l.name}</span>
                <span className="ml-auto text-xs text-mute">{l.country}</span>
              </label>
            ))}
          </div>
        </section>

        <section className="card card-pad">
          <h2 className="font-semibold">Kursy z The Odds API</h2>
          <p className="mb-3 mt-1 text-xs text-mute">
            Dla meczów, których nie wycenia DraftKings (np. Ekstraklasa), aplikacja pobiera prawdziwe kursy europejskich bukmacherów z The Odds API.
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
                <input type="checkbox" className="h-4 w-4 accent-[#3ecf8e]" checked={s.oddsApiLeagues.includes(l.id)} onChange={() => toggle("oddsApiLeagues", l.id)} />
                <span className="text-sm">{l.name}</span>
              </label>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-mute">Wystarczy zaznaczyć ligi bez kursów DraftKings. Dla pozostałych The Odds API jest używane tylko wtedy, gdy DraftKings nie poda kursu.</p>
        </section>

        <section className="card card-pad">
          <h2 className="mb-3 font-semibold">Wyświetlanie</h2>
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
          <label className="mt-4 flex min-h-[44px] cursor-pointer items-center gap-3">
            <input type="checkbox" className="h-4 w-4 accent-[#3ecf8e]" checked={s.onlyWithOdds} onChange={(e) => setS({ ...s, onlyWithOdds: e.target.checked })} />
            <span className="text-sm">Na liście nadchodzących pokazuj tylko mecze z kursami</span>
          </label>
        </section>

        <section className="card card-pad">
          <h2 className="mb-3 font-semibold">Rozliczanie i konto</h2>
          <ul className="space-y-2 text-sm">
            <li>Rozliczanie przy otwartej aplikacji: <b className="text-win">co 45 s</b></li>
            <li>Rozliczanie w tle (cron): {st ? (st.cron.configured ? <b className="text-win">skonfigurowane</b> : <b className="text-warn">brak CRON_SECRET</b>) : "…"}</li>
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
