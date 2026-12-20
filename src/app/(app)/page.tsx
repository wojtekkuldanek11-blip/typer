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
import { Empty, Freshness, Kpi, LiveDot, PageHeader, Skeleton } from "@/components/ui";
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
      <PageHeader title="Dashboard" sub="Twoje wirtualne typowanie na prawdziwych meczach." />

      <section className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6">
        <Kpi label="Saldo" value={balance === null ? "–" : fmtMoney(balance)} hint={s.inPlay ? `w grze: ${fmtMoney(s.inPlay)}` : "wirtualne monety"} />
        <Kpi label="Łączny zysk" value={fmtSigned(s.profit)} tone={s.profit > 0 ? "pos" : s.profit < 0 ? "neg" : null} hint={`ROI ${(s.roi * 100).toFixed(1)}%`} />
        <Kpi label="Kupony" value={s.total} hint={`${s.pending} oczekujących`} />
        <Kpi label="Wygrane" value={s.won} tone="pos" />
        <Kpi label="Przegrane" value={s.lost} tone="neg" />
        <Kpi label="Skuteczność" value={`${(s.winRate * 100).toFixed(0)}%`} hint="wygrane / rozstrzygnięte" />
      </section>

      <section className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="card card-pad">
          <h2 className="mb-3 font-semibold">Historia salda</h2>
          <BalanceChart data={series} />
        </div>
        <div className="card card-pad">
          <h2 className="mb-3 font-semibold">Wyniki kuponów</h2>
          <OutcomeDonut won={s.won} lost={s.lost} voided={s.void} pending={s.pending} />
        </div>
      </section>

      <section className="mt-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold"><LiveDot />Na żywo</h2>
          <Freshness updatedAt={live.updatedAt} error={live.error} loading={live.loading} onReload={live.reload} />
        </div>
        {live.loading && !live.data ? <Skeleton rows={2} /> : live.data?.events.length ? (
          <div className="card overflow-hidden">{live.data.events.slice(0, 6).map((e) => <MatchRow key={e.id} e={e} showLeague />)}</div>
        ) : <Empty>Teraz nie trwa żaden mecz z wybranych lig.</Empty>}
      </section>

      <section className="mt-6 grid gap-6 2xl:grid-cols-2">
        <div>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Najbliższe mecze</h2>
            <Link href="/mecze" className="flex items-center gap-1 text-sm text-accent">Wszystkie <ArrowRight size={14} /></Link>
          </div>
          {upcoming.loading && !upcoming.data ? <Skeleton rows={4} /> : next.length ? (
            <div className="card overflow-hidden">{next.map((e) => <MatchRow key={e.id} e={e} showLeague />)}</div>
          ) : <Empty>Brak nadchodzących meczów z kursami.</Empty>}
        </div>
        <div>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Ostatnie kupony</h2>
            <Link href="/kupony" className="flex items-center gap-1 text-sm text-accent">Wszystkie <ArrowRight size={14} /></Link>
          </div>
          {!bets ? <Skeleton rows={3} /> : bets.length ? (
            <div className="space-y-3">{bets.slice(0, 4).map((b) => <BetCard key={b.id} bet={b} live={liveMap} />)}</div>
          ) : <Empty>Nie masz jeszcze kuponów. Wybierz kurs przy meczu, aby zacząć.</Empty>}
        </div>
      </section>
    </>
  );
}
