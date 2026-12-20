"use client";
import { useMemo, useState } from "react";
import { useBets, useTx } from "@/lib/useData";
import { balanceSeries, groupProfit, profitByDay, profitOf, selectionAccuracy, summarize } from "@/lib/analytics";
import { BalanceChart, ProfitBars, ProfitList } from "@/components/charts";
import { Empty, Kpi, PageHeader, Skeleton, Tabs } from "@/components/ui";
import { fmtDateTime, fmtMoney, fmtOdds, fmtSigned } from "@/lib/format";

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
  const byLeague = useMemo(() => groupProfit(inPeriod, (b) => b.bet_selections.map((x) => x.league_name)), [inPeriod]);
  const byKind = useMemo(() => groupProfit(inPeriod, (b) => [b.kind === "acca" ? "Kupony AKO" : "Pojedyncze"]), [inPeriod]);
  const accuracy = useMemo(() => selectionAccuracy(inPeriod), [inPeriod]);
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
        <Kpi label="ROI" value={`${(s.roi * 100).toFixed(1)}%`} hint="zysk / postawione" />
        <Kpi label="Skuteczność kuponów" value={`${(s.winRate * 100).toFixed(0)}%`} hint={`${s.won} W · ${s.lost} P`} />
        <Kpi label="Postawione" value={fmtMoney(s.staked)} hint={`${s.won + s.lost + s.void} rozliczonych`} />
        <Kpi label="Średni kurs" value={fmtOdds(s.avgOdds)} />
      </section>

      <section className="mt-4 grid gap-4 xl:grid-cols-2">
        <div className="card card-pad"><h2 className="mb-3 font-semibold">Saldo</h2><BalanceChart data={series} /></div>
        <div className="card card-pad"><h2 className="mb-3 font-semibold">Zysk dzienny</h2><ProfitBars data={daily} /></div>
      </section>

      <section className="mt-4 grid gap-4 xl:grid-cols-3">
        <div className="card card-pad"><h2 className="mb-3 font-semibold">Zysk wg ligi</h2><ProfitList rows={byLeague} /></div>
        <div className="card card-pad"><h2 className="mb-3 font-semibold">Pojedyncze vs AKO</h2><ProfitList rows={byKind} /></div>
        <div className="card card-pad">
          <h2 className="mb-3 font-semibold">Skuteczność wg rodzaju typu</h2>
          {accuracy.length ? (
            <ul className="space-y-2.5">
              {accuracy.map((a) => (
                <li key={a.key}>
                  <div className="mb-1 flex justify-between gap-2 text-sm"><span className="truncate">{a.key}</span><span className="num font-semibold">{Math.round(a.rate * 100)}%</span></div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-panel2"><div className="h-full rounded-full bg-accent" style={{ width: `${a.rate * 100}%` }} /></div>
                  <div className="mt-0.5 text-[11px] text-mute">{a.won} trafione / {a.won + a.lost}</div>
                </li>
              ))}
            </ul>
          ) : <p className="py-6 text-center text-sm text-mute">Brak rozliczonych typów.</p>}
        </div>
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
                  <td className="td"><div className="font-medium">{b.kind === "acca" ? `AKO · ${b.bet_selections.length}` : b.bet_selections[0]?.pick_label}</div><div className="text-xs text-mute">{fmtDateTime(b.placed_at)} · kurs {fmtOdds(b.total_odds)} · stawka {fmtMoney(b.stake)}</div></td>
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
