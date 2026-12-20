"use client";
import Link from "next/link";
import { useApp } from "@/components/providers";
import { usePoll } from "@/lib/hooks";
import { Empty, ErrorBox, Freshness, LiveDot, PageHeader, Skeleton, TeamLogo } from "@/components/ui";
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
  return (
    <Link href={matchHref(e)} className={`card block animate-fadeIn p-4 transition-colors hover:border-mute/40 ${isLive ? "border-live/30" : ""}`}>
      <div className="mb-3 flex items-center justify-between text-xs">
        <span className="text-mute">{e.leagueName}</span>
        {isLive ? <span className="font-bold text-live"><LiveDot />{e.clock || e.statusDetail}</span> : <span className="font-semibold text-mute">{e.statusDetail || "Koniec"}</span>}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
        <div className="flex min-w-0 flex-col items-center gap-1.5 text-center">
          <TeamLogo src={e.home.logo} size={36} />
          <span className="w-full truncate text-sm font-semibold">{e.home.name}</span>
        </div>
        <div key={`${e.home.score}-${e.away.score}`} className="num animate-flash rounded-lg px-3 py-1 text-3xl font-bold">{e.home.score ?? 0}:{e.away.score ?? 0}</div>
        <div className="flex min-w-0 flex-col items-center gap-1.5 text-center">
          <TeamLogo src={e.away.logo} size={36} />
          <span className="w-full truncate text-sm font-semibold">{e.away.name}</span>
        </div>
      </div>
      {e.goals.length || e.cards.some((c) => c.red) ? (
        <ul className="mt-3 space-y-1 border-t border-line pt-3 text-xs">
          {e.goals.map((g, i) => (
            <li key={`g${i}`} className={`flex gap-2 ${g.teamId === e.away.id ? "flex-row-reverse text-right" : ""}`}>
              <span className="num w-10 flex-none text-mute">{g.minute}</span>
              <span>⚽ {g.player}{g.ownGoal ? " (sam.)" : ""}{g.penalty ? " (k.)" : ""}</span>
            </li>
          ))}
          {e.cards.filter((c) => c.red).map((c, i) => (
            <li key={`c${i}`} className={`flex gap-2 ${c.teamId === e.away.id ? "flex-row-reverse text-right" : ""}`}>
              <span className="num w-10 flex-none text-mute">{c.minute}</span>
              <span><span className="mr-1 inline-block h-3 w-2 rounded-sm bg-loss align-middle" />{c.player}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </Link>
  );
}
