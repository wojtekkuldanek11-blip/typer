"use client";
import Link from "next/link";
import { useState } from "react";
import type { BetRow } from "@/lib/db-types";
import type { MatchEvent } from "@/lib/types";
import { dayLabel, fmtDateTime, fmtMoney, fmtOdds, fmtTime } from "@/lib/format";
import { StatusBadge, TeamLogo, LiveDot } from "./ui";
import { useApp } from "./providers";
import { postJson } from "@/lib/hooks";

const ICON: Record<string, string> = { won: "✓", lost: "✕", void: "↺", pending: "•" };
const ICON_CLS: Record<string, string> = { won: "text-win", lost: "text-loss", void: "text-warn", pending: "text-mute" };

export function BetCard({ bet, live, readOnly }: { bet: BetRow; live?: Map<string, MatchEvent>; readOnly?: boolean }) {
  const { toast, refresh, bump } = useApp();
  const [busy, setBusy] = useState(false);
  const canCancel = !readOnly && bet.status === "pending" && bet.bet_selections.every((s) => Date.parse(s.kickoff) > Date.now());
  const net = bet.status === "pending" ? null : bet.payout - bet.stake;

  const cancel = async () => {
    setBusy(true);
    const res = await postJson(`/api/bets/${bet.id}/cancel`, {});
    setBusy(false);
    if (!res.ok) return toast(res.data.error ?? "Nie udało się anulować", "err");
    toast("Kupon anulowany, stawka wróciła na saldo", "ok");
    await refresh();
    bump();
  };

  return (
    <article className={`card relative overflow-hidden transition-[border-color,box-shadow] duration-200 hover:border-[#323b46] hover:shadow-lift ${bet.status === "won" ? "border-win/30" : ""}`}>
      <span className={`absolute inset-y-0 left-0 w-1 ${bet.status === "won" ? "bg-win" : bet.status === "lost" ? "bg-loss" : bet.status === "void" ? "bg-warn" : bet.status === "cancelled" ? "bg-mute/40" : "bg-accent/40"}`} aria-hidden />
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
        <div className="flex items-center gap-2 text-xs text-mute">
          <StatusBadge status={bet.status} />
          <span>{bet.kind === "acca" ? `${new Set(bet.bet_selections.map((x) => x.event_id)).size < bet.bet_selections.length ? "Kreator / AKO" : "AKO"} · ${bet.bet_selections.length}` : "Pojedynczy"}</span>
          <span>· {fmtDateTime(bet.placed_at)}</span>
        </div>
        {canCancel ? (
          <button onClick={cancel} disabled={busy} className="text-xs font-semibold text-mute hover:text-loss">Anuluj kupon</button>
        ) : null}
      </header>
      <ul className="divide-y divide-line">
        {bet.bet_selections.map((s) => {
          const e = live?.get(s.event_id);
          return (
            <li key={s.id} className="grid grid-cols-[20px_minmax(0,1fr)_auto] items-start gap-3 px-4 py-2.5">
              <span className={`num pt-0.5 text-center font-bold ${ICON_CLS[s.status]}`}>{ICON[s.status]}</span>
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold">{s.pick_label}</div>
                <div className="truncate text-xs text-mute">{s.market_label}</div>
                <Link href={`/mecz/${s.league}/${s.event_id}`} className="mt-0.5 flex items-center gap-1.5 text-xs text-mute hover:text-ink">
                  <TeamLogo src={s.home_logo} size={14} />
                  <span className="truncate">{s.home} – {s.away}</span>
                  <TeamLogo src={s.away_logo} size={14} />
                </Link>
                <div className="mt-0.5 text-[11px] text-mute">
                  {e && e.state === "in" ? (
                    <span className="num text-[13px] font-semibold text-live"><LiveDot />{e.home.score ?? 0}:{e.away.score ?? 0} · {e.clock}</span>
                  ) : s.result_note ? (
                    <span>{s.result_note}</span>
                  ) : (
                    <span>{s.league_name} · {dayLabel(s.kickoff)} {fmtTime(s.kickoff)}</span>
                  )}
                </div>
              </div>
              <span className="num pt-0.5 text-base font-semibold leading-none">{fmtOdds(s.book_odds ?? s.odds)}</span>
            </li>
          );
        })}
      </ul>
      <footer className="grid grid-cols-3 gap-2 border-t border-line bg-panel2/40 px-4 py-2.5 text-xs">
        <div>
          <div className="text-mute">Stawka</div><div className="num text-sm font-semibold">{fmtMoney(bet.stake)}</div>
          {bet.stake_net !== null && bet.stake_net < bet.stake && bet.status !== "cancelled" ? <div className="num text-[11px] text-mute">w grze {fmtMoney(bet.stake_net)}</div> : null}
        </div>
        <div><div className="text-mute">Kurs</div><div className="num text-lg font-semibold leading-tight">{fmtOdds(bet.total_odds)}</div></div>
        <div className="text-right">
          {bet.status === "pending" ? (
            <><div className="text-mute">Możliwy zwrot</div><div className="num text-sm font-semibold text-accent">{fmtMoney(bet.potential_return)}</div></>
          ) : (
            <><div className="text-mute">{bet.status === "won" ? "Zwrot" : "Wynik"}</div>
              <div className={`num text-sm font-semibold ${net! > 0 ? "text-win" : net! < 0 ? "text-loss" : "text-mute"}`}>
                {bet.status === "won" || bet.status === "void" ? fmtMoney(bet.payout) : net! < 0 ? `−${fmtMoney(-net!)}` : "0,00"}
              </div>
              {bet.status === "won" ? <div className="num text-[11px] text-win">zysk {net! >= 0 ? "+" : "−"}{fmtMoney(Math.abs(net!))}</div> : null}
              {bet.win_tax > 0 ? <div className="num text-[11px] text-mute">podatek od wygranej −{fmtMoney(bet.win_tax)}</div> : null}
            </>
          )}
        </div>
      </footer>
    </article>
  );
}
