"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useApp } from "@/components/providers";
import { usePoll } from "@/lib/hooks";
import { Empty, ErrorBox, Freshness, LeagueBadge, LivePill, PageHeader, Skeleton, TeamLogo, teamColor } from "@/components/ui";
import { LiveOdds, matchHref } from "@/components/match-row";
import type { MatchEvent } from "@/lib/types";

type Res = { events: MatchEvent[]; errors: string[]; updatedAt: string };

export default function LivePage() {
  const { settings } = useApp();
  const live = usePoll<Res>("/api/events?view=live", settings.refreshSeconds * 1000);
  const done = usePoll<Res>("/api/events?view=results", 120_000);
  const todayDone = (done.data?.events ?? []).filter((e) => Date.now() - Date.parse(e.date) < 18 * 3600_000);

  return (
    <>
      <PageHeader
        title="LIVE"
        sub={`Odświeżanie co ${settings.refreshSeconds} s (zmienisz w Ustawieniach). Źródło: ESPN.`}
        right={<Freshness updatedAt={live.updatedAt} error={live.error} loading={live.loading} onReload={live.reload} />}
      />
      {live.error ? <ErrorBox>Nie udało się odświeżyć wyników ({live.error}). Pokazuję dane z ostatniej udanej aktualizacji.</ErrorBox> : null}
      {live.loading && !live.data ? <Skeleton rows={3} /> : live.data?.events.length ? (
        <div className="stagger grid gap-3 md:grid-cols-2">{live.data.events.map((e) => <LiveCard key={e.id} e={e} />)}</div>
      ) : <Empty>Teraz nie trwa żaden mecz z wybranych lig.</Empty>}

      <h2 className="mb-3 mt-8 text-lg font-semibold">Zakończone dziś</h2>
      {done.loading && !done.data ? <Skeleton rows={2} /> : todayDone.length ? (
        <div className="stagger grid gap-3 md:grid-cols-2">{todayDone.map((e) => <LiveCard key={e.id} e={e} />)}</div>
      ) : <Empty>Brak zakończonych meczów z ostatnich godzin.</Empty>}
    </>
  );
}

/** Pokazuje „GOL!”, gdy wynik z ESPN wzrósł od poprzedniego odczytu. */
function useGoalFlash(e: MatchEvent) {
  const total = (e.home.score ?? 0) + (e.away.score ?? 0);
  const prev = useRef(total);
  const [goal, setGoal] = useState<{ side: "home" | "away"; n: number } | null>(null);
  const prevHome = useRef(e.home.score ?? 0);
  useEffect(() => {
    if (total > prev.current) {
      const side = (e.home.score ?? 0) > prevHome.current ? "home" : "away";
      setGoal((g) => ({ side, n: (g?.n ?? 0) + 1 }));
      const t = setTimeout(() => setGoal(null), 6000);
      prev.current = total;
      prevHome.current = e.home.score ?? 0;
      return () => clearTimeout(t);
    }
    prev.current = total;
    prevHome.current = e.home.score ?? 0;
  }, [total, e.home.score]);
  return goal;
}

function LiveCard({ e }: { e: MatchEvent }) {
  const isLive = e.state === "in";
  const goal = useGoalFlash(e);
  const hc = teamColor(e.home.color), ac = teamColor(e.away.color);
  return (
    <div className={`group relative overflow-hidden rounded-xl border bg-panel/90 p-4 pl-5 transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-lift ${isLive ? "border-live/25 hover:border-live/50" : "border-line hover:border-mute/40"}`}>
      <span className="absolute inset-y-0 left-0 w-1" style={{ background: `linear-gradient(${hc} 50%, ${ac} 50%)` }} aria-hidden />
      <span className="pointer-events-none absolute -left-10 top-1/2 h-32 w-32 -translate-y-1/2 rounded-full opacity-20 blur-3xl transition-opacity duration-300 group-hover:opacity-40" style={{ background: hc }} aria-hidden />
      <span className="pointer-events-none absolute -right-10 top-1/2 h-32 w-32 -translate-y-1/2 rounded-full opacity-20 blur-3xl transition-opacity duration-300 group-hover:opacity-40" style={{ background: ac }} aria-hidden />
      {goal ? (
        <span key={goal.n} className="pointer-events-none absolute inset-0 z-10 grid place-items-center bg-ground/40 backdrop-blur-[1px]" aria-live="polite">
          <span className="animate-goal rounded-xl bg-accent px-5 py-2 text-2xl font-black tracking-tight text-accent-ink shadow-glow">
            GOL! {goal.side === "home" ? e.home.short : e.away.short}
          </span>
        </span>
      ) : null}
      <Link href={matchHref(e)} className="relative block">
      <div className="mb-3 flex items-center justify-between gap-2">
        <LeagueBadge league={e.league} logo={e.leagueLogo} round={e.round} size="sm" />
        {isLive ? <LivePill>{e.clock || e.statusDetail}</LivePill> : <span className="text-xs font-bold text-mute">Koniec</span>}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <TeamLogo src={e.home.logo} size={34} className="transition-transform duration-300 group-hover:scale-110" />
          <span className="min-w-0 truncate text-sm font-extrabold">{e.home.short}</span>
        </div>
        <div key={`${e.home.score}-${e.away.score}`} className="num relative animate-flash rounded-lg px-2 text-[34px] font-bold leading-none">
          {e.home.score ?? 0}<span className="px-1 text-mute">:</span>{e.away.score ?? 0}
        </div>
        <div className="flex min-w-0 flex-row-reverse items-center gap-2.5 text-right">
          <TeamLogo src={e.away.logo} size={34} className="transition-transform duration-300 group-hover:scale-110" />
          <span className="min-w-0 truncate text-sm font-extrabold">{e.away.short}</span>
        </div>
      </div>
      {e.goals.length || e.cards.some((c) => c.red) ? (
        <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 border-t border-line pt-3 text-xs">
          {[...e.goals.map((g) => ({ ...g, kind: "goal" as const })), ...e.cards.filter((c) => c.red).map((c) => ({ ...c, kind: "red" as const }))]
            .sort((a, b) => parseInt(a.minute) - parseInt(b.minute))
            .map((x, i) => (
              <li key={i} className={`flex min-w-0 items-center gap-1.5 ${x.teamId === e.away.id ? "col-start-2 flex-row-reverse text-right" : "col-start-1"}`}>
                <span className="num flex-none text-mute">{x.minute}</span>
                {x.kind === "goal" ? (
                  <svg viewBox="0 0 16 16" className="h-3 w-3 flex-none" aria-label="Gol"><circle cx="8" cy="8" r="7" fill="#edf1f5" /><path d="M8 4.5l2.6 1.9-1 3.1H6.4l-1-3.1z" fill="#0e1114" /></svg>
                ) : <span className="inline-block h-3 w-2 flex-none rounded-[2px] bg-loss" aria-label="Czerwona kartka" />}
                <span className="min-w-0 truncate">{x.player}{x.kind === "goal" && x.ownGoal ? " (sam.)" : ""}{x.kind === "goal" && x.penalty ? " (k.)" : ""}</span>
              </li>
            ))}
        </ul>
      ) : null}
      </Link>
      {isLive ? <div className="relative mt-3 grid grid-cols-3 gap-1.5"><LiveOdds e={e} total /></div> : null}
    </div>
  );
}
