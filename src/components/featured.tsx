"use client";
import Link from "next/link";
import { dayLabel, fmtTime } from "@/lib/format";
import type { MatchEvent } from "@/lib/types";
import { matchHref, OddsButton, slipItem } from "./match-row";
import { LeagueBadge, TeamLogo, teamColor } from "./ui";

/** Najbliższy mecz z kursami, w kolorach obu klubów. */
export function Featured({ e }: { e: MatchEvent | null }) {
  if (!e || !e.odds?.home) return <div className="grid min-h-[250px] place-items-center rounded-2xl border border-dashed border-line p-6 text-center text-sm text-mute">Gdy pojawi się mecz z kursami, zobaczysz go tutaj.</div>;
  const o = e.odds, h = teamColor(e.home.color, "#76e11f"), a = teamColor(e.away.color, "#5a6675");
  const item = (pick: string, label: string, odds: number | null) => (odds ? slipItem(e, "1X2", "Wynik meczu (90 min)", pick, label, odds, o.source) : null);
  return (
    <div className="group relative flex min-h-[250px] flex-col overflow-hidden rounded-2xl border border-line bg-[#0b0e11]">
      <div className="pointer-events-none absolute inset-0 transition-opacity duration-500 group-hover:opacity-100" style={{ opacity: 0.75, background: `linear-gradient(105deg, ${h}66 0%, ${h}1f 38%, transparent 49.8%), linear-gradient(285deg, ${a}66 0%, ${a}1f 38%, transparent 49.8%)` }} aria-hidden />
      <span className="pointer-events-none absolute inset-y-[-20%] left-1/2 w-px rotate-[15deg] bg-white/15" aria-hidden />
      <Link href={matchHref(e)} className="relative flex flex-1 flex-col p-5 pb-3">
        <div className="flex items-center justify-between gap-2"><LeagueBadge league={e.league} logo={e.leagueLogo} round={e.round} size="sm" /><span className="text-xs font-semibold text-ink/80">Najbliższy mecz</span></div>
        <div className="my-auto grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 py-3 text-center">
          <span className="flex min-w-0 flex-col items-center gap-2"><TeamLogo src={e.home.logo} size={60} className="drop-shadow-[0_6px_18px_rgba(0,0,0,.6)] transition-transform duration-300 group-hover:-translate-x-1 group-hover:scale-110" /><span className="w-full truncate text-sm font-extrabold">{e.home.short}</span></span>
          <span className="px-1"><span className="num block text-[34px] font-semibold leading-none">{fmtTime(e.date)}</span><span className="mt-1 block text-xs font-semibold text-ink/75">{dayLabel(e.date)}</span></span>
          <span className="flex min-w-0 flex-col items-center gap-2"><TeamLogo src={e.away.logo} size={60} className="drop-shadow-[0_6px_18px_rgba(0,0,0,.6)] transition-transform duration-300 group-hover:translate-x-1 group-hover:scale-110" /><span className="w-full truncate text-sm font-extrabold">{e.away.short}</span></span>
        </div>
      </Link>
      <div className="relative grid grid-cols-3 gap-2 px-5 pb-5">
        <OddsButton label="1" odds={o.home} open={o.open?.home} item={item("1", e.home.name, o.home)} />
        <OddsButton label="X" odds={o.draw} open={o.open?.draw} item={item("X", "Remis", o.draw)} />
        <OddsButton label="2" odds={o.away} open={o.open?.away} item={item("2", e.away.name, o.away)} />
      </div>
    </div>
  );
}
