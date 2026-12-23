"use client";
import Link from "next/link";
import { useMemo } from "react";
import { ArrowRight, Flame, Snowflake } from "lucide-react";
import { useApp } from "@/components/providers";
import { useBets, useTx } from "@/lib/useData";
import { usePoll } from "@/lib/hooks";
import { balanceSeries, streaks, summarize } from "@/lib/analytics";
import { fmtMoney, fmtSigned } from "@/lib/format";
import { BalanceChart, OutcomeDonut } from "@/components/charts";
import { RecentBets, useWide } from "@/components/recent-bets";
import { Featured } from "@/components/featured";
import { MatchRow } from "@/components/match-row";
import { AnimatedNumber, Empty, Freshness, LiveDot, Skeleton, Stat } from "@/components/ui";
import type { MatchEvent } from "@/lib/types";

type EventsRes = { events: MatchEvent[]; errors: string[]; updatedAt: string };

export default function Dashboard() {
  const { balance, settings } = useApp();
  const { bets } = useBets();
  const { tx } = useTx();
  const live = usePoll<EventsRes>("/api/events?view=live", settings.refreshSeconds * 1000);
  const upcoming = usePoll<EventsRes>("/api/events?view=upcoming", 120_000);

  const cups = usePoll<EventsRes>("/api/events?view=cups", 300_000);

  const favs = usePoll<EventsRes>(settings.favorites.length ? "/api/events?view=favorites" : null, settings.refreshSeconds * 1000);
  // najpierw trwające, potem nadchodzące, na końcu wczorajsze wyniki
  const rank = { in: 0, pre: 1, post: 2, void: 3 };
  const favList = [...(favs.data?.events ?? [])].sort((a, b) => rank[a.state] - rank[b.state] || a.date.localeCompare(b.date)).slice(0, 6);

  const s = useMemo(() => summarize(bets ?? []), [bets]);
  const streak = useMemo(() => streaks(bets ?? []), [bets]);
  const wide = useWide();
  const series = useMemo(() => balanceSeries(tx ?? []), [tx]);
  const playing = (live.data?.events ?? []).filter((e) => e.state === "in");
  const next = (upcoming.data?.events ?? []).filter((e) => e.odds?.home).slice(0, 9);
  // najwyżej 3 mecze z jednego pucharu, żeby jedna runda nie zajęła całej listy
  const cupList = useMemo(() => {
    const seen = new Map<string, number>();
    return (cups.data?.events ?? []).filter((e) => {
      const n = seen.get(e.league) ?? 0;
      seen.set(e.league, n + 1);
      return n < 3;
    }).slice(0, 10);
  }, [cups.data]);

  return (
    <>
      {settings.favorites.length ? (
        <section className="mb-6">
          <h2 className="section-title mb-3">Ulubione drużyny</h2>
          {!favs.data ? <Skeleton rows={1} /> : favList.length ? <div className="card stagger overflow-hidden">{favList.map((e) => <MatchRow key={e.id} e={e} showLeague />)}</div>
            : <p className="card px-5 py-4 text-sm text-mute">{settings.favorites.map((t) => t.name).slice(0, 4).join(", ")}: brak meczów w najbliższym tygodniu.</p>}
        </section>
      ) : null}
      <section className="grid gap-4 md:grid-cols-2">
        <div className="relative flex min-h-[250px] flex-col overflow-hidden rounded-2xl border border-line bg-panel">
          <span className="pointer-events-none absolute -left-24 -top-32 h-80 w-80 animate-drift rounded-full bg-accent/[0.14] blur-3xl" aria-hidden />
          <Link href="/portfel" className="relative block p-5 pb-2">
            <h1 className="text-sm font-bold text-mute">Twoje saldo</h1>
            <div className="num mt-1 bg-gradient-to-br from-[#a9ff58] to-accent bg-clip-text text-5xl font-bold leading-none text-transparent">{balance === null ? "–" : <AnimatedNumber value={balance} format={fmtMoney} duration={1000} />}</div>
            <p className="mt-2 text-sm text-mute">{s.inPlay ? <>W grze <span className="num text-ink">{fmtMoney(s.inPlay)}</span> na {s.pending} {s.pending === 1 ? "kuponie" : "kuponach"}</> : "Wybierz kurs przy meczu, aby postawić kupon."}</p>
          </Link>
          <div className="relative mt-auto px-1 pb-1"><BalanceChart data={series} height={130} mini /></div>
        </div>
        {upcoming.loading && !upcoming.data ? <div className="skeleton min-h-[250px] !rounded-2xl" /> : <Featured e={next[0] ?? null} />}
      </section>

      <dl className="card stagger mt-4 grid grid-cols-2 gap-x-5 gap-y-5 p-5 sm:grid-cols-4">
        <Stat label="Łączny zysk" value={<AnimatedNumber value={s.profit} format={fmtSigned} />} tone={s.profit > 0 ? "pos" : s.profit < 0 ? "neg" : null} hint={`${(s.roi * 100).toFixed(1).replace(".", ",").replace("-", "−")}% z postawionych`} />
        <Stat label="Skuteczność" value={s.won + s.lost ? `${(s.winRate * 100).toFixed(0)}%` : "–"} hint={`${s.won} wygranych, ${s.lost} przegranych`} />
        <Stat label="Passa" value={streak.kind ? <span className="inline-flex items-center gap-1.5">{streak.kind === "won" ? <Flame size={20} className="text-warn" /> : <Snowflake size={19} className="text-[#7dbbff]" />}{streak.current}</span> : "–"} hint={streak.kind ? `${streak.kind === "won" ? "wygrane" : "przegrane"}, rekord ${streak.bestWon}` : "jeszcze brak"} />
        <Stat label="Kupony" value={s.total} hint={`${s.pending} w grze`} />
      </dl>

      {/* sekcja pojawia się tylko wtedy, gdy naprawdę trwa jakiś mecz */}
      {playing.length ? (
        <section className="mt-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="section-title"><LiveDot />Na żywo</h2>
            <Freshness updatedAt={live.updatedAt} error={live.error} loading={live.loading} onReload={live.reload} />
          </div>
          <div className="card stagger overflow-hidden">{playing.slice(0, 6).map((e) => <MatchRow key={e.id} e={e} showLeague />)}</div>
        </section>
      ) : null}

      <section className="mt-6">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="section-title">Najbliższe mecze</h2>
          <Link href="/mecze" className="group flex items-center gap-1 text-sm font-semibold text-accent">Wszystkie <ArrowRight size={14} className="transition-transform duration-200 group-hover:translate-x-1" /></Link>
        </div>
        {upcoming.loading && !upcoming.data ? <Skeleton rows={4} /> : next.length > 1 ? (
          <div className="card stagger overflow-hidden">{next.slice(1).map((e) => <MatchRow key={e.id} e={e} showLeague />)}</div>
        ) : <Empty>Brak kolejnych meczów z kursami.</Empty>}
      </section>

      {cups.loading || cupList.length ? (
        <section className="mt-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="section-title">Puchary i superpuchary</h2>
            <Link href="/ligi" className="group flex items-center gap-1 text-sm font-semibold text-accent">Wszystkie <ArrowRight size={14} className="transition-transform duration-200 group-hover:translate-x-1" /></Link>
          </div>
          {!cups.data ? <Skeleton rows={3} /> : <div className="card stagger overflow-hidden">{cupList.map((e) => <MatchRow key={e.id} e={e} showLeague />)}</div>}
        </section>
      ) : null}

      {wide === false ? <div className="mt-6"><RecentBets count={4} /></div> : null}

      {bets && bets.length ? (
        <section className="card card-pad mt-6">
          <h2 className="section-title mb-3">Wyniki kuponów</h2>
          <OutcomeDonut won={s.won} lost={s.lost} voided={s.void} pending={s.pending} />
        </section>
      ) : null}
    </>
  );
}
