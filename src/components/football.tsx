"use client";
import Link from "next/link";
import { fmtTime } from "@/lib/format";
import type { MatchEvent, PastGame, StandingGroup, StandingRow } from "@/lib/types";
import { TeamLogo } from "./ui";

export type Res = "Z" | "R" | "P";
export const resOf = (g: { home: { id: string; score: number | null }; away: { score: number | null } }, teamId: string): Res => {
  const h = g.home.score ?? 0, a = g.away.score ?? 0;
  if (h === a) return "R";
  return (g.home.id === teamId) === h > a ? "Z" : "P";
};
const RES_TITLE: Record<Res, string> = { Z: "Zwycięstwo", R: "Remis", P: "Porażka" };

export function ResultBadge({ r, size = 20 }: { r: Res; size?: number }) {
  return <span title={RES_TITLE[r]} style={{ width: size, height: size }} className={`grid flex-none place-items-center rounded text-[10px] font-extrabold ${r === "Z" ? "bg-win text-accent-ink" : r === "P" ? "bg-loss text-white" : "bg-[#3a434e] text-ink"}`}>{r}</span>;
}

export const teamHref = (league: string, id: string) => `/druzyna/${league}/${id}`;

export function StandingsTable({ league, group, highlight = [], compact }: { league: string; group: StandingGroup; highlight?: string[]; compact?: boolean }) {
  const zones = [...new Map(group.rows.filter((r) => r.zone).map((r) => [r.zone!.label, r.zone!])).values()];
  const cols = compact ? "grid-cols-[34px_minmax(0,1fr)_34px_44px_40px]" : "grid-cols-[34px_minmax(0,1fr)_34px_44px_40px] sm:grid-cols-[40px_minmax(0,1fr)_40px_40px_40px_40px_70px_50px_54px]";
  const wide = compact ? "hidden" : "hidden sm:block";
  return (
    <div>
      <div className="card overflow-hidden" role="table" aria-label={group.name}>
        <div className={`grid ${cols} items-center gap-1 border-b border-line bg-[#12161b] px-3 py-2 text-center text-[11px] font-semibold text-mute`} role="row">
          <span>#</span><span className="text-left">Drużyna</span><span title="Mecze">M</span>
          <span className={wide} title="Zwycięstwa">Z</span><span className={wide} title="Remisy">R</span><span className={wide} title="Porażki">P</span><span className={wide}>Gole</span>
          <span title="Różnica bramek">+/−</span><span title="Punkty">Pkt</span>
        </div>
        {group.rows.map((r) => <Row key={r.teamId} r={r} league={league} cols={cols} wide={wide} on={highlight.includes(r.teamId)} />)}
      </div>
      {!compact && zones.length ? (
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-mute">
          {zones.map((z) => <li key={z.label} className="flex items-center gap-1.5"><span className="h-3 w-1 rounded-full" style={{ background: z.color }} />{z.label}</li>)}
        </ul>
      ) : null}
    </div>
  );
}

function Row({ r, league, cols, wide, on }: { r: StandingRow; league: string; cols: string; wide: string; on: boolean }) {
  return (
    <Link href={teamHref(league, r.teamId)} role="row" className={`group relative grid ${cols} items-center gap-1 border-t border-line/60 px-3 py-2 text-center text-sm transition-colors first-of-type:border-t-0 hover:bg-white/[0.035] ${on ? "bg-accent/[0.08]" : ""}`}>
      {r.zone ? <span className="absolute inset-y-1.5 left-0 w-[3px] rounded-r-full" style={{ background: r.zone.color }} title={r.zone.label} /> : null}
      <span className="num text-[15px] font-semibold text-mute">{r.rank}</span>
      <span className="flex min-w-0 items-center gap-2.5 text-left"><TeamLogo src={r.logo} size={22} className="transition-transform duration-200 group-hover:scale-110" /><span className={`truncate ${on ? "font-extrabold" : "font-semibold"}`}>{r.short}</span></span>
      <span className="num">{r.played}</span>
      <span className={`num ${wide}`}>{r.won}</span><span className={`num ${wide}`}>{r.drawn}</span><span className={`num ${wide}`}>{r.lost}</span>
      <span className={`num text-mute ${wide}`}>{r.gf}:{r.ga}</span>
      <span className={`num ${r.gd > 0 ? "text-win" : r.gd < 0 ? "text-loss" : "text-mute"}`}>{r.gd > 0 ? `+${r.gd}` : String(r.gd).replace("-", "−")}</span>
      <span className="num text-[17px] font-bold">{r.points}</span>
    </Link>
  );
}

const shortDate = (iso: string) => new Date(iso).toLocaleDateString("pl-PL", { day: "numeric", month: "short", ...(Math.abs(Date.parse(iso) - Date.now()) > 200 * 86400_000 ? { year: "2-digit" as const } : {}) });

/** Jedna linia z meczem: data, drużyny, wynik i (opcjonalnie) rezultat z perspektywy jednej drużyny. */
export function GameLine({ g, teamId, href, sub }: { g: PastGame; teamId?: string; href?: string; sub?: string }) {
  const hs = g.home.score, as = g.away.score, played = hs !== null && as !== null;
  const inner = (
    <>
      <span className="w-14 flex-none text-[11px] leading-tight text-mute">{shortDate(g.date)}</span>
      <span className="min-w-0 flex-1 space-y-1">
        {[{ t: g.home, s: hs, w: played && hs > as }, { t: g.away, s: as, w: played && as > hs }].map(({ t, s, w }) => (
          <span key={t.id + t.name} className="flex items-center gap-2 text-sm">
            <TeamLogo src={t.logo} size={16} />
            <span className={`min-w-0 truncate ${w ? "font-extrabold" : "font-medium text-ink/80"}`}>{t.name}</span>
            {played ? <span className={`num ml-auto text-base leading-none ${w ? "font-bold" : "text-mute"}`}>{s}</span> : null}
          </span>
        ))}
        {sub ?? g.competition ? <span className="block truncate text-[11px] text-mute">{sub ?? g.competition}</span> : null}
      </span>
      {played && teamId ? <ResultBadge r={resOf(g, teamId)} size={22} /> : !played ? <span className="num text-base font-semibold">{fmtTime(g.date)}</span> : null}
    </>
  );
  const cls = "flex items-center gap-3 px-4 py-2.5";
  return href ? <Link href={href} className={`${cls} transition-colors hover:bg-white/[0.03]`}>{inner}</Link> : <div className={cls}>{inner}</div>;
}

export const asGame = (e: MatchEvent): PastGame => ({
  id: e.id, date: e.date, competition: e.leagueName,
  home: { id: e.home.id, name: e.home.name, logo: e.home.logo, score: e.state === "pre" ? null : e.home.score },
  away: { id: e.away.id, name: e.away.name, logo: e.away.logo, score: e.state === "pre" ? null : e.away.score },
});
