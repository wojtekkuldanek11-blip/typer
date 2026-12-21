"use client";
import Link from "next/link";
import { useMemo } from "react";
import { ArrowRight } from "lucide-react";
import { useApp } from "@/components/providers";
import { useBets, useTx } from "@/lib/useData";
import { usePoll } from "@/lib/hooks";
import { balanceSeries, summarize } from "@/lib/analytics";
import { fmtMoney, fmtSigned } from "@/lib/format";
import { BalanceChart, OutcomeDonut } from "@/components/charts";
import { BetCard } from "@/components/bet-card";
import { MatchRow } from "@/components/match-row";
import { Empty, Freshness, LiveDot, Skeleton, Stat } from "@/components/ui";
import type { MatchEvent } from "@/lib/types";

type EventsRes = { events: MatchEvent[]; errors: string[]; updatedAt: string };

export default function Dashboard() {
  const { balance, settings } = useApp();
  const { bets } = useBets();
  const { tx } = useTx();
  const live = usePoll<EventsRes>("/api/events?view=live", settings.refreshSeconds * 1000);
  const upcoming = usePoll<EventsRes>("/api/events?view=upcoming", 120_000);

  const s = useMemo(() => summarize(bets ?? []), [bets]);
  const series = useMemo(() => balanceSeries(tx ?? []), [tx]);
  const liveMap = useMemo(() => new Map((live.data?.events ?? []).map((e) => [e.id, e])), [live.data]);
  const next = (upcoming.data?.events ?? []).filter((e) => e.odds?.home).slice(0, 8);

  return (
    <>
      <section className="overflow-hidden rounded-2xl border border-line bg-panel">
        <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:items-end">
          <div>
            <h1 className="text-sm font-bold text-mute">Twoje saldo</h1>
            <div className="num mt-1 text-5xl font-bold leading-none text-accent sm:text-6xl">{balance === null ? "–" : fmtMoney(balance)}</div>
            <p className="mt-2 text-sm text-mute">
              {s.inPlay ? <>W grze <span className="num text-ink">{fmtMoney(s.inPlay)}</span> na {s.pending} {s.pending === 1 ? "kuponie" : "kuponach"}</> : "Wybierz kurs przy meczu, aby postawić kupon."}
            </p>
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4 lg:border-l lg:border-line lg:pl-6">
            <Stat label="Łączny zysk" value={fmtSigned(s.profit)} tone={s.profit > 0 ? "pos" : s.profit < 0 ? "neg" : null} hint={`ROI ${(s.roi * 100).toFixed(1)}%`} />
            <Stat label="Kupony" value={s.total} hint={`${s.pending} w grze`} />
            <Stat label="Wygrane / przegr." value={<><span className="text-win">{s.won}</span><span className="px-1 text-mute">/</span><span className="text-loss">{s.lost}</span></>} />
            <Stat label="Skuteczność" value={`${(s.winRate * 100).toFixed(0)}%`} />
          </dl>
        </div>
        <div className="border-t border-line px-2 pb-2 pt-3 sm:px-4">
          <BalanceChart data={series} height={180} />
        </div>
      </section>

      <section className="mt-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="section-title"><LiveDot />Na żywo</h2>
          <Freshness updatedAt={live.updatedAt} error={live.error} loading={live.loading} onReload={live.reload} />
        </div>
        {live.loading && !live.data ? <Skeleton rows={2} /> : live.data?.events.length ? (
          <div className="card overflow-hidden">{live.data.events.slice(0, 6).map((e) => <MatchRow key={e.id} e={e} showLeague />)}</div>
        ) : <Empty>Teraz nie trwa żaden mecz z wybranych lig.</Empty>}
      </section>

      <section className="mt-6 grid gap-6 2xl:grid-cols-2">
        <div>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="section-title">Najbliższe mecze</h2>
            <Link href="/mecze" className="flex items-center gap-1 text-sm text-accent">Wszystkie <ArrowRight size={14} /></Link>
          </div>
          {upcoming.loading && !upcoming.data ? <Skeleton rows={4} /> : next.length ? (
            <div className="card overflow-hidden">{next.map((e) => <MatchRow key={e.id} e={e} showLeague />)}</div>
          ) : <Empty>Brak nadchodzących meczów z kursami.</Empty>}
        </div>
        <div>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="section-title">Ostatnie kupony</h2>
            <Link href="/kupony" className="flex items-center gap-1 text-sm text-accent">Wszystkie <ArrowRight size={14} /></Link>
          </div>
          {!bets ? <Skeleton rows={3} /> : bets.length ? (
            <div className="space-y-3">{bets.slice(0, 4).map((b) => <BetCard key={b.id} bet={b} live={liveMap} />)}</div>
          ) : <Empty>Nie masz jeszcze kuponów. Wybierz kurs przy meczu, aby zacząć.</Empty>}
          {bets && bets.length ? (
            <div className="card card-pad mt-4">
              <h2 className="section-title mb-3">Wyniki kuponów</h2>
              <OutcomeDonut won={s.won} lost={s.lost} voided={s.void} pending={s.pending} />
            </div>
          ) : null}
        </div>
      </section>
    </>
  );
}
