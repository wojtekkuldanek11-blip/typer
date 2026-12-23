"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Search, Star, X } from "lucide-react";
import { useApp } from "./providers";
import { Flag, TeamLogo } from "./ui";
import { fmtTime } from "@/lib/format";
import { LEAGUE_BY_ID } from "@/lib/leagues";
import type { FavTeam } from "@/lib/settings";
import type { MatchEvent } from "@/lib/types";

/** Gwiazdka: dodaje drużynę do ulubionych albo ją usuwa. */
export function FavStar({ team, size = 18, label }: { team: FavTeam; size?: number; label?: boolean }) {
  const { settings, saveSettings, toast } = useApp();
  const on = settings.favorites.some((t) => t.id === team.id);
  const toggle = async () => {
    if (!on && settings.favorites.length >= 20) return toast("Możesz mieć najwyżej 20 ulubionych drużyn", "err");
    const favorites = on ? settings.favorites.filter((t) => t.id !== team.id) : [...settings.favorites, team];
    await saveSettings({ ...settings, favorites }, on ? `${team.name}: usunięto z ulubionych` : `${team.name} jest w ulubionych`);
  };
  return (
    <button onClick={toggle} aria-pressed={on} aria-label={`${team.name}: ${on ? "usuń z ulubionych" : "dodaj do ulubionych"}`}
      className={`inline-flex min-h-[42px] min-w-[42px] flex-none items-center justify-center gap-2 rounded-xl transition-all active:scale-90 ${label ? `border px-4 text-sm font-bold ${on ? "border-warn/40 bg-warn/10 text-warn" : "border-line bg-panel2 text-ink hover:border-warn/40"}` : on ? "text-warn" : "text-mute hover:text-warn"}`}>
      <Star key={String(on)} size={size} fill={on ? "currentColor" : "none"} className={on ? "animate-pop" : ""} />{label ? (on ? "W ulubionych" : "Do ulubionych") : null}
    </button>
  );
}

type Hit = { id: string; name: string; logo: string | null; league: string; next: MatchEvent | null };

/** Okno wyszukiwania drużyn. */
export function SearchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { settings } = useApp();
  const [q, setQ] = useState("");
  const [res, setRes] = useState<{ q: string; teams: Hit[]; error?: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const path = usePathname();
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => close.current(), [path]);
  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    input.current?.select();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open]);
  const term = q.trim();
  useEffect(() => {
    if (term.length < 2) return;
    const c = new AbortController();
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/search?q=${encodeURIComponent(term)}`, { signal: c.signal });
        const d = await r.json();
        setRes({ q: term, teams: d.teams ?? [], error: r.ok ? undefined : d.error });
      } catch (e) {
        if ((e as Error).name !== "AbortError") setRes({ q: term, teams: [], error: "Brak połączenia. Spróbuj jeszcze raz." });
      }
    }, 300);
    return () => { clearTimeout(t); c.abort(); };
  }, [term]);
  if (!open) return null;
  const ready = res?.q === term;
  const list: Hit[] = term.length < 2 ? settings.favorites.map((t) => ({ ...t, next: null })) : res?.teams ?? [];
  return (
    <div className="fixed inset-0 z-[55] px-3 pt-[max(12px,env(safe-area-inset-top))] sm:pt-[10vh]" role="dialog" aria-modal="true" aria-label="Szukaj drużyny">
      <button className="absolute inset-0 animate-fadeIn bg-black/70 backdrop-blur-md" onClick={onClose} aria-label="Zamknij wyszukiwarkę" />
      <div className="relative mx-auto max-w-xl animate-rise overflow-hidden rounded-2xl border border-white/10 bg-panel shadow-[0_40px_90px_-20px_#000]">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search size={20} className={term.length >= 2 && !ready ? "animate-pulse text-accent" : "text-mute"} />
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Wpisz drużynę, np. Real" aria-label="Nazwa drużyny" className="h-16 min-w-0 flex-1 bg-transparent text-lg font-semibold outline-none focus-visible:outline-none placeholder:font-medium placeholder:text-mute" />
          <button onClick={onClose} className="grid h-10 w-10 place-items-center rounded-xl text-mute hover:bg-panel2 hover:text-ink" aria-label="Zamknij"><X size={19} /></button>
        </div>
        <div className="max-h-[65vh] overflow-y-auto p-2" aria-live="polite">
          {term.length < 2 && list.length ? <p className="px-3 pb-1 pt-2 text-xs font-semibold text-mute">Twoje ulubione</p> : null}
          {list.map((t) => (
            <div key={t.id} className="flex items-center gap-1 rounded-xl transition-colors hover:bg-white/[0.04]">
              <Link href={`/druzyna/${t.league}/${t.id}`} className="flex min-w-0 flex-1 items-center gap-3 p-2.5">
                <TeamLogo src={t.logo} size={38} />
                <span className="min-w-0">
                  <span className="block truncate font-bold">{t.name}</span>
                  <span className="flex items-center gap-1.5 text-xs text-mute"><Flag code={LEAGUE_BY_ID[t.league]?.flag} size={10} />{LEAGUE_BY_ID[t.league]?.name}</span>
                </span>
              </Link>
              {t.next ? (
                <Link href={`/mecz/${t.next.league}/${t.next.id}`} className="flex-none rounded-xl bg-panel2 px-3 py-2 text-right text-xs hover:bg-[#232a33]">
                  <span className="block max-w-[130px] truncate font-bold">{t.next.home.id === t.id ? `z ${t.next.away.short}` : `u ${t.next.home.short}`}</span>
                  <span className={t.next.state === "in" ? "font-bold text-live" : "text-mute"}>{t.next.state === "in" ? `na żywo ${t.next.home.score}:${t.next.away.score}` : `${new Date(t.next.date).toLocaleDateString("pl-PL", { day: "numeric", month: "2-digit" })} ${fmtTime(t.next.date)}`}</span>
                </Link>
              ) : null}
              <FavStar team={{ id: t.id, name: t.name, league: t.league, logo: t.logo }} />
            </div>
          ))}
          {term.length < 2 && !list.length ? <p className="px-4 py-8 text-center text-sm text-mute">Wpisz co najmniej 2 litery. Gwiazdką dodasz drużynę do ulubionych.</p> : null}
          {term.length >= 2 && !list.length ? <p className="px-4 py-8 text-center text-sm text-mute">{!ready ? "Szukam…" : res?.error ?? `Nie ma drużyny „${term}” w rozgrywkach z aplikacji.`}</p> : null}
        </div>
      </div>
    </div>
  );
}
