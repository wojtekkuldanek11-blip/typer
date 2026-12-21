"use client";
import Link from "next/link";
import { useApp } from "@/components/providers";
import { usePoll } from "@/lib/hooks";
import { Empty, ErrorBox, Freshness, LeagueBadge, LivePill, PageHeader, Skeleton, TeamLogo, teamColor } from "@/components/ui";
import { matchHref } from "@/components/match-row";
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
        <div className="grid gap-3 md:grid-cols-2">{live.data.events.map((e) => <LiveCard key={e.id} e={e} />)}</div>
      ) : <Empty>Teraz nie trwa żaden mecz z wybranych lig.</Empty>}

      <h2 className="mb-3 mt-8 text-lg font-semibold">Zakończone dziś</h2>
      {done.loading && !done.data ? <Skeleton rows={2} /> : todayDone.length ? (
        <div className="grid gap-3 md:grid-cols-2">{todayDone.map((e) => <LiveCard key={e.id} e={e} />)}</div>
      ) : <Empty>Brak zakończonych meczów z ostatnich godzin.</Empty>}
    </>
  );
}

function LiveCard({ e }: { e: MatchEvent }) {
  const isLive = e.state === "in";
  const hc = teamColor(e.home.color), ac = teamColor(e.away.color);
  return (
    <Link href={matchHref(e)} className={`relative block overflow-hidden rounded-xl border bg-panel p-4 pl-5 transition-colors hover:border-mute/40 ${isLive ? "border-live/25" : "border-line"}`}>
      <span className="absolute inset-y-0 left-0 w-1" style={{ background: `linear-gradient(${hc} 50%, ${ac} 50%)` }} aria-hidden />
      <div className="mb-3 flex items-center justify-between gap-2">
        <LeagueBadge league={e.league} logo={e.leagueLogo} size="sm" />
        {isLive ? <LivePill>{e.clock || e.statusDetail}</LivePill> : <span className="text-xs font-bold text-mute">Koniec</span>}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <TeamLogo src={e.home.logo} size={34} />
          <span className="min-w-0 truncate text-sm font-extrabold">{e.home.short}</span>
        </div>
        <div key={`${e.home.score}-${e.away.score}`} className="num animate-flash rounded-lg px-2 text-[34px] font-bold leading-none">
          {e.home.score ?? 0}<span className="px-1 text-mute">:</span>{e.away.score ?? 0}
        </div>
        <div className="flex min-w-0 flex-row-reverse items-center gap-2.5 text-right">
          <TeamLogo src={e.away.logo} size={34} />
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
  );
}
