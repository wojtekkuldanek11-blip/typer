"use client";
import { useMemo, useState } from "react";
import { useBets } from "@/lib/useData";
import { useApp } from "@/components/providers";
import { profitOf, summarize } from "@/lib/analytics";
import { Empty, Kpi, PageHeader, Skeleton, StatusBadge } from "@/components/ui";
import { BetCard } from "@/components/bet-card";
import { fmtDateTime, fmtMoney, fmtOdds, fmtSigned } from "@/lib/format";
import { LEAGUES } from "@/lib/leagues";
import type { BetRow } from "@/lib/db-types";

export default function HistoryPage() {
  const { bets } = useBets();
  const { toast } = useApp();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [league, setLeague] = useState("all");
  const [team, setTeam] = useState("");
  const [status, setStatus] = useState("all");
  const [open, setOpen] = useState<string | null>(null);

  const list = useMemo(() => {
    const t = team.trim().toLowerCase();
    return (bets ?? []).filter((b) => {
      const d = new Date(b.placed_at).toLocaleDateString("sv-SE");
      if (from && d < from) return false;
      if (to && d > to) return false;
      if (status !== "all" && b.status !== status) return false;
      if (league !== "all" && !b.bet_selections.some((s) => s.league === league)) return false;
      if (t && !b.bet_selections.some((s) => `${s.home} ${s.away}`.toLowerCase().includes(t))) return false;
      return true;
    });
  }, [bets, from, to, league, team, status]);
  const s = summarize(list);

  const exportCsv = async () => {
    const rows = [["data", "status", "rodzaj", "stawka", "kurs", "wyplata", "zysk", "typy"]];
    for (const b of list) rows.push([fmtDateTime(b.placed_at), b.status, b.kind, String(b.stake), String(b.total_odds), String(b.payout), String(profitOf(b)), b.bet_selections.map((x) => `${x.home}-${x.away}: ${x.pick_label} @${x.odds}`).join(" | ")]);
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(";")).join("\n");
    try {
      await navigator.clipboard.writeText(csv);
      toast("Skopiowano historię jako CSV – wklej do arkusza", "ok");
    } catch {
      toast("Przeglądarka nie pozwoliła skopiować do schowka", "err");
    }
  };

  return (
    <>
      <PageHeader title="Historia" sub="Wszystkie kupony z filtrami." right={<button className="btn-ghost" onClick={exportCsv}>Kopiuj CSV</button>} />
      <div className="card card-pad mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        <div><label className="label" htmlFor="f-from">Od</label><input id="f-from" type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div><label className="label" htmlFor="f-to">Do</label><input id="f-to" type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} /></div>
        <div>
          <label className="label" htmlFor="f-league">Liga</label>
          <select id="f-league" className="input" value={league} onChange={(e) => setLeague(e.target.value)}>
            <option value="all">Wszystkie</option>
            {LEAGUES.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
        </div>
        <div><label className="label" htmlFor="f-team">Drużyna</label><input id="f-team" className="input" placeholder="np. Arsenal" value={team} onChange={(e) => setTeam(e.target.value)} /></div>
        <div>
          <label className="label" htmlFor="f-status">Status</label>
          <select id="f-status" className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">Wszystkie</option>
            <option value="pending">Oczekujące</option>
            <option value="won">Wygrane</option>
            <option value="lost">Przegrane</option>
            <option value="cashed">Wykupione</option>
            <option value="void">Zwroty</option>
            <option value="cancelled">Anulowane</option>
          </select>
        </div>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Kupony" value={s.total} hint={`${s.won} W · ${s.lost} P · ${s.void} Z`} />
        <Kpi label="Postawione (rozliczone)" value={fmtMoney(s.staked)} />
        <Kpi label="Zwroty" value={fmtMoney(s.returned)} />
        <Kpi label="Zysk / strata" value={fmtSigned(s.profit)} tone={s.profit > 0 ? "pos" : s.profit < 0 ? "neg" : null} hint={`skuteczność ${(s.winRate * 100).toFixed(0)}%`} />
      </div>

      {!bets ? <Skeleton rows={5} /> : !list.length ? <Empty>Brak kuponów dla wybranych filtrów.</Empty> : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[640px]">
            <thead><tr><th className="th">Data</th><th className="th">Typy</th><th className="th">Status</th><th className="th text-right">Stawka</th><th className="th text-right">Kurs</th><th className="th text-right">Wynik</th></tr></thead>
            <tbody>
              {list.slice(0, 500).map((b) => <Row key={b.id} b={b} open={open === b.id} onToggle={() => setOpen(open === b.id ? null : b.id)} />)}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function Row({ b, open, onToggle }: { b: BetRow; open: boolean; onToggle: () => void }) {
  const p = profitOf(b);
  const first = b.bet_selections[0];
  return (
    <>
      <tr className="cursor-pointer hover:bg-panel2/50" onClick={onToggle}>
        <td className="td whitespace-nowrap text-mute">{fmtDateTime(b.placed_at)}</td>
        <td className="td max-w-[320px]">
          <div className="truncate font-medium">{first ? `${first.pick_label}` : "–"}{b.bet_selections.length > 1 ? ` + ${b.bet_selections.length - 1}` : ""}</div>
          <div className="truncate text-xs text-mute">{first ? `${first.home} – ${first.away}` : ""}</div>
        </td>
        <td className="td"><StatusBadge status={b.status} /></td>
        <td className="td num text-right">{fmtMoney(b.stake)}</td>
        <td className="td num text-right">{fmtOdds(b.total_odds)}</td>
        <td className={`td num text-right font-semibold ${p > 0 ? "text-win" : p < 0 ? "text-loss" : "text-mute"}`}>{b.status === "pending" ? "–" : fmtSigned(p)}</td>
      </tr>
      {open ? <tr><td colSpan={6} className="border-t border-line bg-ground p-3"><BetCard bet={b} /></td></tr> : null}
    </>
  );
}
