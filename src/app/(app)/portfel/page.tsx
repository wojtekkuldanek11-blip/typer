"use client";
import { useMemo, useState } from "react";
import { useApp } from "@/components/providers";
import { useBets, useTx } from "@/lib/useData";
import { postJson } from "@/lib/hooks";
import { summarize } from "@/lib/analytics";
import { Empty, Kpi, PageHeader, Skeleton, AnimatedNumber } from "@/components/ui";
import { fmtDateTime, fmtMoney, fmtSigned } from "@/lib/format";

const TYPE_PL: Record<string, string> = { deposit: "Doładowanie", withdraw: "Wypłata", stake: "Stawka kuponu", payout: "Wygrana", cashout: "Wykup kuponu", refund: "Zwrot", reset: "Reset konta", challenge: "Wpisowe (wyzwanie)", challenge_win: "Wygrane wyzwanie", duel: "Pojedynek", duel_win: "Wygrany pojedynek" };

export default function WalletPage() {
  const { balance, toast, refresh, bump } = useApp();
  const { tx } = useTx();
  const { bets } = useBets();
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [type, setType] = useState("all");
  const s = summarize(bets ?? []);
  const list = useMemo(() => (tx ?? []).filter((t) => type === "all" || t.type === type), [tx, type]);

  const adjust = async (sign: 1 | -1) => {
    const v = Number(amount.replace(",", "."));
    if (!(v > 0)) return toast("Podaj kwotę większą od zera", "err");
    setBusy(true);
    const res = await postJson<{ balance?: number }>("/api/wallet", { amount: sign * v, note });
    setBusy(false);
    if (!res.ok) return toast(res.data.error ?? "Nie udało się", "err");
    toast(sign > 0 ? `Dodano ${fmtMoney(v)} monet` : `Odjęto ${fmtMoney(v)} monet`, "ok");
    setAmount("");
    setNote("");
    await refresh();
    bump();
  };

  return (
    <>
      <PageHeader title="Portfel" sub="Wirtualne monety – nie da się ich wymienić na prawdziwe pieniądze." />
      <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="card card-pad bg-gradient-to-br from-[#123527] to-panel">
          <div className="text-sm text-mute">Aktualne saldo</div>
          <div className="num mt-1 text-4xl font-bold text-accent sm:text-5xl">{balance === null ? "–" : <AnimatedNumber value={balance} format={fmtMoney} duration={1000} />}</div>
          <div className="mt-2 text-sm text-mute">W grze: <span className="num text-ink">{fmtMoney(s.inPlay)}</span> · Zysk z typowania: <span className={`num ${s.profit >= 0 ? "text-win" : "text-loss"}`}>{fmtSigned(s.profit)}</span></div>
        </div>
        <div className="card card-pad">
          <h2 className="section-title mb-3 ">Dodaj lub odejmij środki</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label" htmlFor="w-amount">Kwota</label><input id="w-amount" inputMode="decimal" className="input num" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="np. 1000" /></div>
            <div><label className="label" htmlFor="w-note">Opis (opcjonalnie)</label><input id="w-note" className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} /></div>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">{[100, 500, 1000, 5000, 10000].map((v) => <button key={v} className="chip" onClick={() => setAmount(String(v))}>{v}</button>)}</div>
          <div className="mt-4 flex gap-2">
            <button className="btn-primary flex-1" disabled={busy} onClick={() => adjust(1)}>Dodaj</button>
            <button className="btn-ghost flex-1" disabled={busy} onClick={() => adjust(-1)}>Odejmij</button>
          </div>
        </div>
      </section>

      <section className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        <Kpi label="Doładowania" value={fmtMoney((tx ?? []).filter((t) => t.type === "deposit").reduce((a, t) => a + t.amount, 0))} />
        <Kpi label="Postawione łącznie" value={fmtMoney(-(tx ?? []).filter((t) => t.type === "stake").reduce((a, t) => a + t.amount, 0))} />
        <Kpi label="Wygrane" value={fmtMoney((tx ?? []).filter((t) => t.type === "payout").reduce((a, t) => a + t.amount, 0))} tone="pos" />
        <Kpi label="Zwroty" value={fmtMoney((tx ?? []).filter((t) => t.type === "refund").reduce((a, t) => a + t.amount, 0))} />
        <Kpi
          label="Zapłacone podatki"
          value={fmtMoney((bets ?? []).filter((b) => b.status !== "cancelled").reduce((a, b) => a + (b.stake_net !== null ? b.stake - b.stake_net : 0) + b.win_tax, 0))}
          hint="od stawek i wygranych"
          tone="neg"
        />
      </section>

      <div className="mb-3 mt-6 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Historia transakcji</h2>
        <select className="input !w-48" value={type} onChange={(e) => setType(e.target.value)} aria-label="Rodzaj transakcji">
          <option value="all">Wszystkie</option>
          {Object.entries(TYPE_PL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      {!tx ? <Skeleton rows={5} /> : !list.length ? <Empty>Brak transakcji.</Empty> : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[560px]">
            <thead><tr><th className="th">Data</th><th className="th">Rodzaj</th><th className="th">Opis</th><th className="th text-right">Kwota</th><th className="th text-right">Saldo po</th></tr></thead>
            <tbody>
              {list.slice(0, 500).map((t) => (
                <tr key={t.id}>
                  <td className="td whitespace-nowrap text-mute">{fmtDateTime(t.created_at)}</td>
                  <td className="td">{TYPE_PL[t.type] ?? t.type}</td>
                  <td className="td text-mute">{t.note}</td>
                  <td className={`td num text-right font-semibold ${t.amount >= 0 ? "text-win" : "text-loss"}`}>{fmtSigned(t.amount)}</td>
                  <td className="td num text-right">{fmtMoney(t.balance_after)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
