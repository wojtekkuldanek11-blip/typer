"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import type { MatchEvent } from "@/lib/types";
import { fmtOdds, fmtTime } from "@/lib/format";
import { LeagueBadge, LivePill, TeamLogo } from "./ui";
import { useSlip, type SlipItem } from "./providers";

export function matchHref(e: { league: string; id: string }) {
  return `/mecz/${e.league}/${e.id}`;
}

export function slipItem(e: MatchEvent, marketKey: string, marketLabel: string, pick: string, pickLabel: string, odds: number, source: string): SlipItem {
  return {
    key: `${e.id}|${marketKey}|${pick}`,
    event_id: e.id, league: e.league, league_name: e.leagueName,
    home: e.home.name, away: e.away.name, kickoff: e.date,
    market_key: marketKey, market_label: marketLabel, pick, pick_label: pickLabel, odds, source,
  };
}

export function OddsButton({ label, odds, item, disabled, wide }: { label: string; odds: number | null | undefined; item: SlipItem | null; disabled?: boolean; wide?: boolean }) {
  const slip = useSlip();
  const on = item ? slip.has(item.key) : false;
  const off = disabled || !item || !odds;
  return (
    <button
      disabled={off}
      aria-pressed={on}
      onClick={() => item && slip.toggle(item)}
      className={`group flex min-h-[44px] min-w-0 items-center justify-between gap-2 rounded-lg px-2.5 text-left transition-colors ${
        on ? "bg-accent text-accent-ink" : "bg-panel2 hover:bg-[#232a33]"
      } ${wide ? "" : "sm:flex-col sm:items-center sm:justify-center sm:gap-0"} disabled:cursor-default disabled:opacity-35 disabled:hover:bg-panel2`}
    >
      <span className={`min-w-0 truncate text-[11px] font-semibold ${on ? "text-accent-ink/75" : "text-mute"}`}>{label}</span>
      <span className="num text-[17px] font-semibold leading-none">{fmtOdds(odds ?? null)}</span>
    </button>
  );
}

export function StatusCell({ e }: { e: MatchEvent }) {
  if (e.state === "in") return <LivePill>{e.clock || e.statusDetail}</LivePill>;
  if (e.state === "post") return <span className="text-xs font-bold text-mute">{e.statusDetail === "FT" ? "Koniec" : e.statusDetail || "Koniec"}</span>;
  if (e.state === "void") return <span className="text-xs font-bold text-warn">Przełożony</span>;
  return <span className="num text-base font-semibold text-ink">{fmtTime(e.date)}</span>;
}

function TeamLine({ t, score, winner, dim }: { t: MatchEvent["home"]; score: number | null | undefined; winner: boolean; dim: boolean }) {
  return (
    <div className="flex items-center gap-2.5 text-[14px]">
      <TeamLogo src={t.logo} size={20} />
      <span className={`min-w-0 truncate ${winner ? "font-extrabold" : "font-semibold"} ${dim ? "text-mute" : ""}`}>{t.name}</span>
      {score !== undefined ? <span key={`${t.id}-${score}`} className={`num ml-auto min-w-[1.5ch] animate-flash rounded px-1 text-right text-lg font-bold leading-none ${dim ? "text-mute" : ""}`}>{score ?? 0}</span> : null}
    </div>
  );
}

export function MatchRow({ e, showLeague }: { e: MatchEvent; showLeague?: boolean }) {
  const o = e.odds;
  const pre = e.state === "pre";
  const showScore = e.state === "in" || e.state === "post";
  const src = o?.source ?? "";
  const hs = e.home.score ?? 0, as = e.away.score ?? 0;
  const done = e.state === "post";
  return (
    <div className={`grid grid-cols-[58px_minmax(0,1fr)] items-center gap-x-3 gap-y-2.5 border-t border-line/70 px-3 py-3 first:border-t-0 sm:grid-cols-[64px_minmax(0,1fr)_240px_20px] sm:px-4 ${e.state === "in" ? "bg-live/[0.035]" : ""}`}>
      <div className="flex justify-center"><StatusCell e={e} /></div>
      <Link href={matchHref(e)} className="min-w-0 space-y-1.5">
        {showLeague ? <div className="mb-0.5"><LeagueBadge league={e.league} logo={e.leagueLogo} size="sm" /></div> : null}
        <TeamLine t={e.home} score={showScore ? e.home.score : undefined} winner={done && hs > as} dim={done && hs < as} />
        <TeamLine t={e.away} score={showScore ? e.away.score : undefined} winner={done && as > hs} dim={done && as < hs} />
      </Link>
      <div className="col-span-2 grid grid-cols-3 gap-1.5 sm:col-span-1">
        {pre || o?.home ? (
          <>
            <OddsButton label="1" odds={o?.home} disabled={!pre} item={pre && o?.home ? slipItem(e, "1X2", "Wynik meczu (90 min)", "1", e.home.name, o.home, src) : null} />
            <OddsButton label="X" odds={o?.draw} disabled={!pre} item={pre && o?.draw ? slipItem(e, "1X2", "Wynik meczu (90 min)", "X", "Remis", o.draw, src) : null} />
            <OddsButton label="2" odds={o?.away} disabled={!pre} item={pre && o?.away ? slipItem(e, "1X2", "Wynik meczu (90 min)", "2", e.away.name, o.away, src) : null} />
          </>
        ) : <span className="col-span-3 hidden text-center text-xs text-mute sm:block">Brak kursów</span>}
      </div>
      <Link href={matchHref(e)} className="hidden justify-center text-mute hover:text-ink sm:flex" aria-label="Szczegóły meczu"><ChevronRight size={18} /></Link>
    </div>
  );
}

/** Grupa meczów jednej ligi – nagłówek z flagą i logo, pod nim wiersze. */
export function LeagueGroup({ league, logo, right, children }: { league: string; logo?: string | null; right?: ReactNode; children: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-xl border border-line bg-panel">
      <header className="flex items-center justify-between gap-3 border-b border-line bg-[#12161b] px-3 py-2.5 sm:px-4">
        <LeagueBadge league={league} logo={logo} />
        {right ? <span className="flex-none text-xs font-semibold text-mute">{right}</span> : null}
      </header>
      {children}
    </section>
  );
}
