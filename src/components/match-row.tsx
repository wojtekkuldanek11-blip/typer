"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronRight, Lock } from "lucide-react";
import type { MatchEvent } from "@/lib/types";
import { fmtOdds, fmtTime } from "@/lib/format";
import { LeagueBadge, LivePill, TeamLogo, teamColor } from "./ui";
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

/** Kierunek ostatniej zmiany kursu (prawdziwej – porównujemy kolejne odczyty z API). */
function useOddsMove(odds: number | null | undefined) {
  const prev = useRef(odds);
  const [move, setMove] = useState<{ dir: "up" | "down"; n: number } | null>(null);
  useEffect(() => {
    const p = prev.current;
    prev.current = odds;
    if (p && odds && p !== odds) {
      setMove((m) => ({ dir: odds > p ? "up" : "down", n: (m?.n ?? 0) + 1 }));
      const t = setTimeout(() => setMove(null), 6000);
      return () => clearTimeout(t);
    }
  }, [odds]);
  return move;
}

export function OddsButton({ label, odds, item, disabled, wide, open }: { label: string; odds: number | null | undefined; item: SlipItem | null; disabled?: boolean; wide?: boolean; /** kurs otwarcia */ open?: number | null }) {
  const slip = useSlip();
  const on = item ? slip.has(item.key) : false;
  const off = disabled || !item || !odds;
  const move = useOddsMove(odds);
  // zmiana od otwarcia; drobne wahania poniżej 2% pomijamy
  const trend = open && odds && Math.abs(odds / open - 1) >= 0.02 ? (odds > open ? "up" : "down") : null;
  return (
    <button
      key={move ? `m${move.n}` : "s"}
      disabled={off}
      aria-pressed={on}
      onClick={() => item && slip.toggle(item)}
      title={trend ? `${trend === "up" ? "Kurs wzrósł" : "Kurs spadł"} od otwarcia (było ${fmtOdds(open)})` : move ? (move.dir === "up" ? "Kurs wzrósł" : "Kurs spadł") : undefined}
      className={`group relative flex min-h-[44px] min-w-0 items-center justify-between gap-2 overflow-hidden rounded-[11px] px-2.5 text-left transition-[transform,background-color,box-shadow] duration-150 active:scale-95 ${
        on ? "animate-pop bg-accent text-accent-ink shadow-glow" : "bg-gradient-to-b from-[#222a33] to-[#191f26] shadow-[inset_0_1px_0_rgba(255,255,255,.05)] hover:-translate-y-px hover:bg-[#232a33] hover:shadow-[inset_0_0_0_1px_#76e11f66]"
      } ${move && !on ? (move.dir === "up" ? "animate-oddsUp" : "animate-oddsDown") : ""} ${wide ? "" : "sm:flex-col sm:items-center sm:justify-center sm:gap-0"} disabled:cursor-default disabled:opacity-35 disabled:hover:translate-y-0 disabled:hover:bg-panel2 disabled:hover:shadow-none`}
    >
      <span className={`min-w-0 truncate text-[11px] font-semibold ${on ? "text-accent-ink/75" : "text-mute group-hover:text-ink/80"}`}>{label}</span>
      <span className="num flex items-center gap-0.5 text-[17px] font-semibold leading-none">
        {fmtOdds(odds ?? null)}
        {(move?.dir ?? trend) ? <span className={`ml-0.5 text-[9px] leading-none ${on ? "text-accent-ink/70" : (move?.dir ?? trend) === "up" ? "text-win" : "text-loss"}`} aria-label={(move?.dir ?? trend) === "up" ? "wzrósł" : "spadł"}>{(move?.dir ?? trend) === "up" ? "▲" : "▼"}</span> : null}
      </span>
    </button>
  );
}

/** "Jutro" albo "8.01" – na listach, które mieszają różne dni. */
function shortDay(iso: string): string | null {
  const d = new Date(iso), key = (x: Date) => x.toLocaleDateString("sv-SE");
  if (key(d) === key(new Date())) return "Dziś";
  if (key(d) === key(new Date(Date.now() + 86400_000))) return "Jutro";
  return d.toLocaleDateString("pl-PL", { day: "numeric", month: "2-digit" });
}

export function StatusCell({ e, day }: { e: MatchEvent; day?: boolean }) {
  if (e.state === "in") return <LivePill>{e.clock || e.statusDetail}</LivePill>;
  if (e.state === "post") return <span className="text-xs font-bold text-mute">{/AET/.test(e.statusName) ? "Po dogr." : /PEN/.test(e.statusName) ? "Po karnych" : e.statusDetail === "FT" ? "Koniec" : e.statusDetail || "Koniec"}</span>;
  if (e.state === "void") return <span className="text-xs font-bold text-warn">Przełożony</span>;
  return <span className="text-center"><span className="num block text-base font-semibold text-ink">{fmtTime(e.date)}</span>{day ? <span className="block text-xs text-mute">{shortDay(e.date)}</span> : null}</span>;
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
    <div className={`group/row relative grid grid-cols-[58px_minmax(0,1fr)] items-center gap-x-3 gap-y-2.5 border-t border-line/70 px-3 py-3 transition-colors duration-200 first:border-t-0 hover:bg-white/[0.025] sm:grid-cols-[64px_minmax(0,1fr)_240px_20px] sm:px-4 ${e.state === "in" ? "bg-live/[0.035]" : ""}`}>
      {/* barwy obu klubów na krawędzi */}
      <span className="pointer-events-none absolute inset-y-3 left-0 w-[3px] rounded-r opacity-60 transition-all duration-200 group-hover/row:inset-y-1.5 group-hover/row:opacity-100" style={{ background: `linear-gradient(${teamColor(e.home.color)} 50%, ${teamColor(e.away.color)} 50%)` }} aria-hidden />
      <div className="flex justify-center"><StatusCell e={e} day={showLeague} /></div>
      <Link href={matchHref(e)} className="min-w-0 space-y-1.5 transition-transform duration-200 group-hover/row:translate-x-0.5">
        {showLeague ? <div className="mb-0.5"><LeagueBadge league={e.league} logo={e.leagueLogo} round={e.round} size="sm" /></div> : null}
        <TeamLine t={e.home} score={showScore ? e.home.score : undefined} winner={done && hs > as} dim={done && hs < as} />
        <TeamLine t={e.away} score={showScore ? e.away.score : undefined} winner={done && as > hs} dim={done && as < hs} />
      </Link>
      <div className="col-span-2 grid grid-cols-3 gap-1.5 sm:col-span-1">
        {e.state === "in" && e.liveClosed !== undefined ? <LiveOdds e={e} /> : pre || o?.home ? (
          <>
            <OddsButton label="1" odds={o?.home} open={pre ? o?.open?.home : null} disabled={!pre} item={pre && o?.home ? slipItem(e, "1X2", "Wynik meczu (90 min)", "1", e.home.name, o.home, src) : null} />
            <OddsButton label="X" odds={o?.draw} open={pre ? o?.open?.draw : null} disabled={!pre} item={pre && o?.draw ? slipItem(e, "1X2", "Wynik meczu (90 min)", "X", "Remis", o.draw, src) : null} />
            <OddsButton label="2" odds={o?.away} open={pre ? o?.open?.away : null} disabled={!pre} item={pre && o?.away ? slipItem(e, "1X2", "Wynik meczu (90 min)", "2", e.away.name, o.away, src) : null} />
          </>
        ) : <span className="col-span-3 hidden text-center text-xs text-mute sm:block">Brak kursów</span>}
      </div>
      <Link href={matchHref(e)} className="hidden justify-center text-mute transition-all duration-200 hover:text-accent group-hover/row:translate-x-0.5 group-hover/row:text-ink sm:flex" aria-label="Szczegóły meczu"><ChevronRight size={18} /></Link>
    </div>
  );
}

/** Kursy w trakcie meczu albo powód, dla którego zakłady są chwilowo zamknięte. */
export function LiveOdds({ e, total }: { e: MatchEvent; total?: boolean }) {
  const o = e.liveOdds;
  if (e.liveClosed || !o) return <span className="col-span-3 flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-panel2/60 px-2 text-center text-xs font-semibold text-mute"><Lock size={12} aria-hidden />{e.liveClosed ?? "Brak kursów na żywo"}</span>;
  const res = (pick: string, name: string, odds: number | null) => <OddsButton label={pick} odds={odds} item={odds && odds > 1.005 ? slipItem(e, "1X2", "Wynik meczu (90 min), na żywo", pick, name, odds, o.source) : null} />;
  const t = total && o.total && o.total.line > (e.home.score ?? 0) + (e.away.score ?? 0) ? o.total : null;
  const line = t ? String(t.line).replace(".", ",") : "";
  const ou = (pick: string, name: string, odds: number) => <OddsButton wide label={name} odds={odds} item={odds > 1.005 ? slipItem(e, `OU:${t!.line}`, `Liczba goli ${line}, na żywo`, pick, name, odds, o.source) : null} />;
  return (
    <>
      {res("1", e.home.name, o.home)}{res("X", "Remis", o.draw)}{res("2", e.away.name, o.away)}
      {t ? <div className="col-span-3 grid grid-cols-2 gap-1.5">{ou("O", `Powyżej ${line}`, t.over)}{ou("U", `Poniżej ${line}`, t.under)}</div> : null}
    </>
  );
}

/** Grupa meczów jednej ligi – nagłówek z flagą i logo, pod nim wiersze. */
export function LeagueGroup({ league, logo, right, children }: { league: string; logo?: string | null; right?: ReactNode; children: ReactNode }) {
  return (
    <section className="animate-rise overflow-hidden rounded-xl border border-line bg-panel/90 transition-colors duration-200 hover:border-[#2f3742]">
      <header className="flex items-center justify-between gap-3 border-b border-line bg-[#12161b] px-3 py-2.5 sm:px-4">
        <LeagueBadge league={league} logo={logo} />
        {right ? <span className="flex-none text-xs font-semibold text-mute">{right}</span> : null}
      </header>
      {children}
    </section>
  );
}
