"use client";
import { useMemo, useState } from "react";
import { useBets, useTx } from "@/lib/useData";
import { balanceSeries, groupProfit, MARKET_GROUP, profitByDay, profitByOdds, profitCalendar, profitOf, splitProfit, streaks, summarize } from "@/lib/analytics";
import { Insights, ProfitCalendar, SplitTable, StreakCard } from "@/components/stats-ui";
import { BalanceChart, ProfitBars, ProfitList } from "@/components/charts";
import { Empty, Kpi, PageHeader, Skeleton, Tabs } from "@/components/ui";
import { fmtPct, fmtDateTime, fmtMoney, fmtOdds, fmtSigned } from "@/lib/format";

type Period = "7" | "30" | "90" | "365" | "all";

export default function StatsPage() {
  const { bets } = useBets();
  const { tx } = useTx();
  const [period, setPeriod] = useState<Period>("30");
  const days = period === "all" ? null : Number(period);
  const from = days ? Date.now() - days * 86400_000 : 0;

  const inPeriod = useMemo(() => (bets ?? []).filter((b) => Date.parse(b.settled_at ?? b.placed_at) >= from), [bets, from]);
  const s = summarize(inPeriod);
  const series = useMemo(() => balanceSeries((tx ?? []).filter((t) => Date.parse(t.created_at) >= from)), [tx, from]);
  const daily = useMemo(() => profitByDay(bets ?? [], days), [bets, days]);
  const byLeague = useMemo(() => splitProfit(inPeriod, (x) => x.league_name), [inPeriod]);
  const byMarket = useMemo(() => splitProfit(inPeriod, (x) => MARKET_GROUP[x.market] ?? x.market_label), [inPeriod]);
  const byOdds = useMemo(() => profitByOdds(inPeriod), [inPeriod]);
  const calendar = useMemo(() => profitCalendar(bets ?? [], 26), [bets]);
  const streak = useMemo(() => streaks(bets ?? []), [bets]);
  const byKind = useMemo(() => groupProfit(inPeriod, (b) => [b.kind === "system" ? "Systemowe" : b.kind === "acca" ? "Kupony AKO" : "Pojedyncze"]), [inPeriod]);
  const bestTips = useMemo(
    () => inPeriod.flatMap((b) => b.bet_selections.filter((x) => x.status === "won").map((x) => ({ ...x, placed: b.placed_at }))).sort((a, b) => b.odds - a.odds).slice(0, 8),
    [inPeriod],
  );
  const biggest = useMemo(() => inPeriod.filter((b) => b.status === "won").sort((a, b) => profitOf(b) - profitOf(a)).slice(0, 8), [inPeriod]);

  if (!bets || !tx) return <Skeleton rows={6} />;

  return (
    <>
      <PageHeader
        title="Statystyki"
        sub="Zysk, skuteczność i najlepsze typy w wybranym okresie."
        right={<Tabs value={period} onChange={setPeriod} items={[{ id: "7", label: "7 dni" }, { id: "30", label: "30 dni" }, { id: "90", label: "90 dni" }, { id: "365", label: "Rok" }, { id: "all", label: "Całość" }]} />}
      />
      <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <Kpi label="Zysk / strata" value={fmtSigned(s.profit)} tone={s.profit > 0 ? "pos" : s.profit < 0 ? "neg" : null} />
        <Kpi label="ROI" value={fmtPct(s.roi)} hint="zysk do postawionych" />
        <Kpi label="Skuteczność" value={`${(s.winRate * 100).toFixed(0)}%`} hint={`${s.won} z ${s.won + s.lost}`} />
        <Kpi label="Postawione" value={fmtMoney(s.staked)} hint={`${s.won + s.lost + s.void} rozliczonych`} />
        <Kpi label="Średni kurs" value={fmtOdds(s.avgOdds)} />
      </section>

      <Insights bets={inPeriod} />

      <section className="mt-4 grid gap-4 xl:grid-cols-2">
        <div className="card card-pad"><h2 className="section-title mb-3 ">Saldo</h2><BalanceChart data={series} /></div>
        <div className="card card-pad"><h2 className="section-title mb-3 ">Zysk dzienny</h2><ProfitBars data={daily} /></div>
      </section>

      <section className="mt-4 grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <StreakCard s={streak} />
        <BestWorst rows={byMarket} />
      </section>

      <ProfitCalendar weeks={calendar} />

      <section className="mt-4 space-y-4">
        <SplitTable title="Rodzaje zakładów" rows={byMarket} label="typy" />
        <SplitTable title="Ligi" rows={byLeague} label="typy" />
        <SplitTable title="Kurs kuponu" rows={byOdds} label="kupony" />
        <p className="text-xs text-mute">Na kuponach z kilkoma typami stawka i zysk dzielą się po równo między typy, więc suma zgadza się z łącznym zyskiem.</p>
        <div className="card card-pad"><h2 className="section-title mb-3">Pojedyncze i AKO</h2><ProfitList rows={byKind} /></div>
      </section>

      <section className="mt-4 grid gap-4 xl:grid-cols-2">
        <div className="card overflow-hidden">
          <h2 className="border-b border-line px-4 py-3 font-semibold">Najlepsze typy (najwyższy trafiony kurs)</h2>
          {bestTips.length ? (
            <table className="w-full"><tbody>
              {bestTips.map((t) => (
                <tr key={t.id}>
                  <td className="td"><div className="font-medium">{t.pick_label}</div><div className="text-xs text-mute">{t.home} – {t.away} · {t.market_label}</div></td>
                  <td className="td num text-right font-semibold text-win">{fmtOdds(t.odds)}</td>
                </tr>
              ))}
            </tbody></table>
          ) : <div className="p-4"><Empty>Brak trafionych typów.</Empty></div>}
        </div>
        <div className="card overflow-hidden">
          <h2 className="border-b border-line px-4 py-3 font-semibold">Największe wygrane</h2>
          {biggest.length ? (
            <table className="w-full"><tbody>
              {biggest.map((b) => (
                <tr key={b.id}>
                  <td className="td"><div className="font-medium">{b.kind !== "single" ? `${b.kind === "system" ? "System" : "AKO"} · ${b.bet_selections.length}` : b.bet_selections[0]?.pick_label}</div><div className="text-xs text-mute">{fmtDateTime(b.placed_at)} · kurs {fmtOdds(b.total_odds)} · stawka {fmtMoney(b.stake)}</div></td>
                  <td className="td num text-right font-semibold text-win">+{fmtMoney(profitOf(b))}</td>
                </tr>
              ))}
            </tbody></table>
          ) : <div className="p-4"><Empty>Brak wygranych w tym okresie.</Empty></div>}
        </div>
      </section>
    </>
  );
}

/** Najlepszy i najgorszy rodzaj zakładu; potrzeba co najmniej 3 typów, żeby coś z tego wynikało. */
function BestWorst({ rows }: { rows: ReturnType<typeof splitProfit> }) {
  const ok = rows.filter((r) => r.count >= 3);
  const best = ok[0] && ok[0].profit > 0 ? ok[0] : null, worst = ok.length && ok[ok.length - 1].profit < 0 ? ok[ok.length - 1] : null;
  const Box = ({ title, r, tone }: { title: string; r: typeof best; tone: "win" | "loss" }) => (
    <div className={`min-w-0 flex-1 rounded-xl p-4 ${tone === "win" ? "bg-win/[0.08]" : "bg-loss/[0.08]"}`}>
      <div className="text-xs font-semibold text-mute">{title}</div>
      {r ? <><div className="mt-1.5 truncate text-lg font-extrabold">{r.key}</div><div className={`num mt-1 text-2xl font-semibold leading-none ${tone === "win" ? "text-win" : "text-loss"}`}>{fmtSigned(r.profit)}</div><div className="mt-1.5 text-xs text-mute">{r.won} z {r.won + r.lost} trafionych</div></> :
        <p className="mt-2 text-sm text-mute">{!ok.length ? "Potrzeba co najmniej 3 rozliczonych typów jednego rodzaju." : tone === "win" ? "Na razie żaden nie jest na plusie." : "Żaden nie jest na minusie. Oby tak dalej."}</p>}
    </div>
  );
  return <div className="card flex flex-col gap-3 p-4 sm:flex-row"><Box title="Najlepszy rynek" r={best} tone="win" /><Box title="Najgorszy rynek" r={worst} tone="loss" /></div>;
}
