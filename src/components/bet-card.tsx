"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Banknote, Check, Minus, NotebookPen, Share2, Undo2, X } from "lucide-react";
import type { BetRow, SelectionRow } from "@/lib/db-types";
import type { MatchEvent } from "@/lib/types";
import { dayLabel, fmtDateTime, fmtMoney, fmtOdds, fmtTime } from "@/lib/format";
import { AnimatedNumber, LiveDot, StatusBadge, TeamLogo } from "./ui";
import { useApp } from "./providers";
import { ShareBet } from "./share-bet";
import { postJson, usePoll } from "@/lib/hooks";

export type CashQuote = { betId: string; available: boolean; amount: number; reason: string | null };

/** Aktualne kwoty wykupu (tylko gdy na jakimś kuponie mecz już trwa). */
export function useCashQuotes(bets: BetRow[] | null) {
  const started = (bets ?? []).some((b) => b.status === "pending" && b.bet_selections.some((s) => Date.parse(s.kickoff) <= Date.now()));
  const { data, reload } = usePoll<{ quotes: CashQuote[] }>(started ? "/api/cashout" : null, 30_000);
  return { quotes: new Map((data?.quotes ?? []).map((q) => [q.betId, q])), reload };
}

const STRIPE: Record<string, string> = { won: "bg-win", lost: "bg-loss", void: "bg-warn", cashed: "bg-warn", cancelled: "bg-mute/40", pending: "bg-accent/40" };

function Mark({ s, live }: { s: SelectionRow; live: boolean }) {
  const base = "grid h-[22px] w-[22px] flex-none place-items-center rounded-full";
  if (s.status === "won") return <span className={`${base} bg-win text-accent-ink`}><Check size={13} strokeWidth={3.5} aria-label="Trafiony" /></span>;
  if (s.status === "lost") return <span className={`${base} bg-loss text-white`}><X size={13} strokeWidth={3.5} aria-label="Nietrafiony" /></span>;
  if (s.status === "void") return <span className={`${base} bg-warn text-ground`}><Minus size={13} strokeWidth={3.5} aria-label="Zwrot" /></span>;
  return <span className={`${base} border-2 ${live ? "border-live/70" : "border-line"}`}>{live ? <span className="h-2 w-2 animate-pulseDot rounded-full bg-live" /> : null}</span>;
}

/** Pasek minut trwającego meczu. */
function Progress({ clock }: { clock: string }) {
  const m = Math.min(90, Number(clock.match(/^\d+/)?.[0] ?? 0));
  return <span className="mt-1.5 block h-[3px] w-full max-w-[220px] overflow-hidden rounded-full bg-panel2" aria-hidden><span className="block h-full rounded-full bg-live transition-[width] duration-700" style={{ width: `${(m / 90) * 100}%` }} /></span>;
}

export function BetCard({ bet, live, readOnly, cash, onChanged }: { bet: BetRow; live?: Map<string, MatchEvent>; readOnly?: boolean; cash?: CashQuote; onChanged?: () => void }) {
  const { toast, refresh, bump } = useApp();
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [share, setShare] = useState(false);
  const pending = bet.status === "pending";
  const canCancel = !readOnly && pending && !bet.shared_id && bet.bet_selections.every((s) => Date.parse(s.kickoff) > Date.now());
  const net = pending ? 0 : bet.payout - bet.stake;
  const sameGame = new Set(bet.bet_selections.map((x) => x.event_id)).size < bet.bet_selections.length;
  useEffect(() => { if (!cash?.available) setConfirm(false); }, [cash?.available]);

  const done = async (msg: string) => {
    toast(msg, "ok");
    await refresh();
    bump();
    onChanged?.();
  };
  const cancel = async () => {
    setBusy(true);
    const res = await postJson(`/api/bets/${bet.id}/cancel`, {});
    setBusy(false);
    if (!res.ok) return toast(res.data.error ?? "Nie udało się anulować", "err");
    await done("Kupon anulowany, stawka wróciła na saldo");
  };
  const cashOut = async () => {
    if (!cash) return;
    setBusy(true);
    const res = await postJson<{ amount?: number }>(`/api/bets/${bet.id}/cashout`, { amount: cash.amount });
    setBusy(false);
    setConfirm(false);
    if (!res.ok) { onChanged?.(); return toast(res.data.error ?? "Nie udało się wykupić", "err"); }
    await done(`Kupon wykupiony: ${fmtMoney(res.data.amount)}`);
  };

  const partial = bet.kind === "system" && bet.status === "won" && bet.bet_selections.some((s) => s.status === "lost");
  return (
    <article className={`ticket relative overflow-hidden rounded-2xl border bg-panel transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-lift ${bet.status === "won" ? "border-win/40" : "border-line hover:border-[#36404c]"}`}>
      <span className={`absolute inset-x-0 top-0 h-[3px] ${STRIPE[bet.status]}`} aria-hidden />
      {bet.status === "won" ? <span className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full bg-win/15 blur-3xl" aria-hidden /> : null}
      <header className="relative flex items-center justify-between gap-2 px-4 pb-2 pt-4">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-mute">
          <StatusBadge status={bet.status} />
          <span className="font-bold text-ink">{bet.shared_id ? "Wspólny kupon, " : ""}{bet.kind === "system" ? `System ${bet.system_k} z ${bet.bet_selections.length}` : bet.kind === "acca" ? `${sameGame ? "Kreator" : "AKO"}, ${bet.bet_selections.length} typy`.replace(/([5-9]|\d\d) typy/, "$1 typów") : "Pojedynczy"}</span>
          <span>{fmtDateTime(bet.placed_at)}</span>
        </div>
        <button onClick={() => setShare(true)} className="-mr-1.5 grid h-9 w-9 flex-none place-items-center rounded-lg text-mute transition-colors hover:bg-panel2 hover:text-ink" aria-label="Udostępnij kupon jako obrazek" title="Udostępnij jako obrazek"><Share2 size={16} /></button>
      </header>

      <ol className="relative px-4 pb-3">
        {bet.bet_selections.map((s, i) => {
          const e = live?.get(s.event_id);
          const on = pending && !!e && e.state === "in";
          return (
            <li key={s.id} className="relative grid grid-cols-[22px_minmax(0,1fr)_auto] items-start gap-3 py-2.5">
              {i < bet.bet_selections.length - 1 ? <span className="absolute bottom-[-10px] left-[10px] top-[34px] w-[2px] bg-line" aria-hidden /> : null}
              <Mark s={s} live={on && pending} />
              <div className="min-w-0">
                <div className={`truncate text-[15px] font-bold leading-snug ${s.status === "lost" ? "text-mute line-through decoration-loss/60" : ""}`}>{s.pick_label}</div>
                <div className="truncate text-xs text-mute">{s.market_label}</div>
                <Link href={`/mecz/${s.league}/${s.event_id}`} className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-ink/80 hover:text-accent">
                  <TeamLogo src={s.home_logo} size={16} />
                  <span className="truncate">{s.home} – {s.away}</span>
                  <TeamLogo src={s.away_logo} size={16} />
                </Link>
                {on ? (
                  <div className="mt-1"><span className="num text-[14px] font-semibold text-live"><LiveDot />{e.home.score ?? 0}:{e.away.score ?? 0}<span className="ml-2 text-mute">{e.clock}</span></span><Progress clock={e.clock} /></div>
                ) : (
                  <div className="mt-0.5 text-[11px] text-mute">{s.result_note ?? `${s.league_name}, ${dayLabel(s.kickoff).toLowerCase()} ${fmtTime(s.kickoff)}`}</div>
                )}
              </div>
              <span className="num rounded-md bg-panel2 px-2 py-1 text-base font-semibold leading-none">{fmtOdds(s.book_odds ?? s.odds)}</span>
            </li>
          );
        })}
      </ol>

      {bet.note ? <p className="mx-4 mb-3 flex gap-2 rounded-xl bg-panel2/60 px-3 py-2 text-[13px] italic text-ink/85"><NotebookPen size={14} className="mt-0.5 flex-none text-mute" aria-label="Notatka" /><span className="min-w-0 break-words">{bet.note}</span></p> : null}
      <div className="ticket-cut" aria-hidden />

      <footer className="relative grid grid-cols-[auto_auto_minmax(0,1fr)] items-end gap-6 px-4 pb-4 pt-3 text-xs">
        <div>
          <div className="text-mute">Stawka</div><div className="num text-lg font-semibold leading-tight">{fmtMoney(bet.stake)}</div>
          {bet.stake_net !== null && bet.stake_net < bet.stake && bet.status !== "cancelled" ? <div className="num text-[11px] text-mute">w grze {fmtMoney(bet.stake_net)}</div> : null}
        </div>
        <div className="self-start"><div className="text-mute">Kurs</div><div className="num text-lg font-semibold leading-tight">{fmtOdds(bet.total_odds)}</div></div>
        <div className="text-right">
          {pending ? (
            <><div className="text-mute">Możliwa wygrana</div><div className="num text-[26px] font-semibold leading-none text-accent">{fmtMoney(bet.potential_return)}</div></>
          ) : (
            <><div className="text-mute">{bet.status === "won" ? (partial ? "Częściowa wygrana" : "Wypłata") : bet.status === "cashed" ? "Wykup" : bet.status === "lost" ? "Wynik" : "Zwrot"}</div>
              <div className={`num text-[26px] font-semibold leading-none ${bet.status === "won" ? "text-win" : bet.status === "lost" ? "text-loss" : bet.status === "cashed" ? "text-warn" : "text-ink"}`}>
                {bet.status === "lost" ? `−${fmtMoney(bet.stake)}` : fmtMoney(bet.payout)}
              </div>
              {bet.status === "won" || bet.status === "cashed" ? <div className={`num mt-1 text-[12px] ${net >= 0 ? "text-win" : "text-loss"}`}>{net >= 0 ? "zysk +" : "strata −"}{fmtMoney(Math.abs(net))}</div> : null}
              {bet.win_tax > 0 ? <div className="num text-[11px] text-mute">podatek −{fmtMoney(bet.win_tax)}</div> : null}
            </>
          )}
        </div>
      </footer>

      {canCancel ? (
        <div className="px-4 pb-4"><button onClick={cancel} disabled={busy} className="btn-ghost w-full !min-h-[38px] text-xs"><Undo2 size={14} /> Anuluj kupon (zwrot całej stawki)</button></div>
      ) : null}
      {!readOnly && pending && cash ? (
        <div className="px-4 pb-4">
          {cash.available ? (
            confirm ? (
              <div className="grid animate-rise grid-cols-[minmax(0,1fr)_auto] gap-2">
                <button onClick={cashOut} disabled={busy} className="btn bg-warn text-ground hover:brightness-110">{busy ? "Sprawdzam kursy…" : <>Tak, biorę <span className="num text-lg">{fmtMoney(cash.amount)}</span></>}</button>
                <button onClick={() => setConfirm(false)} disabled={busy} className="btn-ghost">Gram dalej</button>
              </div>
            ) : (
              <button onClick={() => setConfirm(true)} className="btn w-full justify-between border border-warn/40 bg-warn/10 text-warn hover:bg-warn/20">
                <span className="flex items-center gap-2"><Banknote size={17} /> Wykup kupon</span>
                <span className="num text-xl font-semibold"><AnimatedNumber value={cash.amount} format={fmtMoney} /></span>
              </button>
            )
          ) : <p className="rounded-lg bg-panel2/60 px-3 py-2 text-xs text-mute">Wykup niedostępny. {cash.reason}</p>}
        </div>
      ) : null}
      {share ? <ShareBet betId={bet.id} onClose={() => setShare(false)} /> : null}
    </article>
  );
}
