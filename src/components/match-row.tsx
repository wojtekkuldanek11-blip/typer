"use client";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { MatchEvent } from "@/lib/types";
import { fmtOdds, fmtTime } from "@/lib/format";
import { TeamLogo, LiveDot } from "./ui";
import { useSlip, type SlipItem } from "./providers";

export function matchHref(e: { league: string; id: string }) {
  return `/mecz/${e.league}/${e.id}`;
}

export function slipItem(e: MatchEvent, marketKey: string, marketLabel: string, pick: string, pickLabel: string, odds: number, source: string): SlipItem {
  return {
    key: `${e.id}|${marketKey}|${pick}`,
    event_id: e.id,
    league: e.league,
    league_name: e.leagueName,
    home: e.home.name,
    away: e.away.name,
    kickoff: e.date,
    market_key: marketKey,
    market_label: marketLabel,
    pick,
    pick_label: pickLabel,
    odds,
    source,
  };
}

export function OddsButton({ label, odds, item, disabled }: { label: string; odds: number | null | undefined; item: SlipItem | null; disabled?: boolean }) {
  const slip = useSlip();
  const on = item ? slip.has(item.key) : false;
  const off = disabled || !item || !odds;
  return (
    <button
      disabled={off}
      onClick={() => item && slip.toggle(item)}
      className={`flex min-h-[44px] min-w-0 flex-col items-center justify-center rounded-lg border px-2 py-1 transition-colors ${
        on ? "border-accent bg-accent text-accent-ink" : "border-line bg-panel2 hover:border-accent/50"
      } disabled:cursor-default disabled:opacity-40 disabled:hover:border-line`}
    >
      <span className={`max-w-full truncate text-[10px] font-medium ${on ? "text-accent-ink/80" : "text-mute"}`}>{label}</span>
      <span className="num text-sm font-semibold">{fmtOdds(odds ?? null)}</span>
    </button>
  );
}

export function StatusCell({ e }: { e: MatchEvent }) {
  if (e.state === "in") return <span className="text-xs font-bold text-live"><LiveDot />{e.clock || e.statusDetail}</span>;
  if (e.state === "post") return <span className="text-xs font-semibold text-mute">{e.statusDetail || "KONIEC"}</span>;
  if (e.state === "void") return <span className="text-xs font-semibold text-warn">{e.statusDetail || "Przełożony"}</span>;
  return <span className="num text-sm text-ink">{fmtTime(e.date)}</span>;
}

export function MatchRow({ e, showLeague }: { e: MatchEvent; showLeague?: boolean }) {
  const o = e.odds;
  const pre = e.state === "pre";
  const showScore = e.state === "in" || e.state === "post";
  const src = o?.source ?? "";
  return (
    <div className={`grid grid-cols-[52px_minmax(0,1fr)] items-center gap-x-3 gap-y-2 border-t border-line px-3 py-2.5 first:border-t-0 sm:grid-cols-[60px_minmax(0,1fr)_216px_24px] ${e.state === "in" ? "bg-live/[0.04]" : ""}`}>
      <div className="text-center"><StatusCell e={e} /></div>
      <Link href={matchHref(e)} className="min-w-0 space-y-1">
        {showLeague ? <div className="truncate text-[11px] text-mute">{e.leagueName}</div> : null}
        {[e.home, e.away].map((t) => (
          <div key={t.id} className="flex items-center gap-2 text-sm">
            <TeamLogo src={t.logo} size={18} />
            <span className="truncate font-medium">{t.name}</span>
            {showScore ? <span key={`${t.id}-${t.score}`} className="num ml-auto animate-flash rounded px-1.5 font-bold">{t.score ?? 0}</span> : null}
          </div>
        ))}
      </Link>
      <div className="col-span-2 grid grid-cols-3 gap-1.5 sm:col-span-1">
        <OddsButton label="1" odds={o?.home} disabled={!pre} item={pre && o?.home ? slipItem(e, "1X2", "Wynik meczu (90 min)", "1", e.home.name, o.home, src) : null} />
        <OddsButton label="X" odds={o?.draw} disabled={!pre} item={pre && o?.draw ? slipItem(e, "1X2", "Wynik meczu (90 min)", "X", "Remis", o.draw, src) : null} />
        <OddsButton label="2" odds={o?.away} disabled={!pre} item={pre && o?.away ? slipItem(e, "1X2", "Wynik meczu (90 min)", "2", e.away.name, o.away, src) : null} />
      </div>
      <Link href={matchHref(e)} className="hidden text-mute hover:text-ink sm:block" aria-label="Szczegóły meczu"><ChevronRight size={18} /></Link>
    </div>
  );
}
