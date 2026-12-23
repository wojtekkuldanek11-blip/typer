"use client";
import Link from "next/link";
import { use } from "react";
import { ArrowLeft } from "lucide-react";
import { asGame, GameLine, resOf, ResultBadge, StandingsTable } from "@/components/football";
import { Empty, ErrorBox, Flag, Skeleton, Stat, TeamLogo, teamColor } from "@/components/ui";
import { FavStar } from "@/components/search";
import { dayLabel, fmtTime } from "@/lib/format";
import { usePoll } from "@/lib/hooks";
import { LEAGUE_BY_ID } from "@/lib/leagues";
import type { MatchEvent, StandingRow } from "@/lib/types";

type Res = { team: { id: string; name: string; logo: string | null; color: string | null }; results: MatchEvent[]; fixtures: MatchEvent[]; row: StandingRow | null; near: StandingRow[] };

export default function TeamPage({ params }: { params: Promise<{ league: string; id: string }> }) {
  const { league, id } = use(params);
  const { data: d, error } = usePoll<Res>(`/api/team/${league}/${id}`, 300_000);
  const l = LEAGUE_BY_ID[league];
  const back = <Link href={`/liga/${league}`} className="mb-3 inline-flex items-center gap-1.5 text-sm text-mute hover:text-ink"><ArrowLeft size={16} /> {l?.name ?? "Liga"}</Link>;
  if (error && !d) return <>{back}<ErrorBox>{error}</ErrorBox></>;
  if (!d) return <>{back}<Skeleton rows={7} /></>;
  const color = teamColor(d.team.color, "#76e11f");
  const last = d.results.slice(0, 10), n = last.length;
  const mine = (e: MatchEvent) => (e.home.id === id ? [e.home.score ?? 0, e.away.score ?? 0] : [e.away.score ?? 0, e.home.score ?? 0]);
  const goals = last.map(mine);
  const pct = (f: (g: number[]) => boolean) => (n ? `${Math.round((goals.filter(f).length / n) * 100)}%` : "–");
  const avg = (i: number) => (n ? (goals.reduce((a, g) => a + g[i], 0) / n).toFixed(1).replace(".", ",") : "–");
  const next = d.fixtures[0];

  return (
    <>
      {back}
      <header className="relative mb-5 overflow-hidden rounded-2xl border border-line bg-[#0b0e11] p-5 sm:p-7">
        <div className="pointer-events-none absolute -left-20 -top-24 h-80 w-80 animate-drift rounded-full opacity-30 blur-3xl" style={{ background: color }} aria-hidden />
        <div className="absolute inset-y-0 left-0 w-1.5" style={{ background: color }} aria-hidden />
        <TeamLogo src={d.team.logo} size={220} className="pointer-events-none absolute -right-8 -top-8 opacity-[0.07]" />
        <div className="relative flex items-center gap-5">
          <TeamLogo src={d.team.logo} size={84} className="drop-shadow-[0_6px_20px_rgba(0,0,0,.6)]" />
          <div className="min-w-0">
            <h1 className="display pr-2 text-[32px] sm:text-[42px]">{d.team.name}</h1>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-mute"><Flag code={l?.flag} size={12} /> {l?.name}{d.row ? <span className="text-ink">{d.row.rank}. miejsce, {d.row.points} pkt</span> : null}</p>
            <div className="mt-3"><FavStar label team={{ id: d.team.id, name: d.team.name, league, logo: d.team.logo }} /></div>
            <div className="mt-3 flex gap-1.5">{[...d.results.slice(0, 5)].reverse().map((e) => <ResultBadge key={e.id} r={resOf(e, id)} size={24} />)}</div>
          </div>
        </div>
      </header>

      {next ? (
        <Link href={`/mecz/${league}/${next.id}`} className="card card-hover mb-5 flex items-center gap-4 p-4">
          <span className="min-w-0 flex-1"><span className="block text-xs text-mute">Następny mecz</span><span className="mt-1 flex items-center gap-2 text-base font-extrabold"><TeamLogo src={next.home.logo} size={22} /><span className="truncate">{next.home.short} – {next.away.short}</span><TeamLogo src={next.away.logo} size={22} /></span></span>
          <span className="flex-none text-right"><span className="num block text-2xl font-semibold leading-none">{fmtTime(next.date)}</span><span className="mt-1 block text-xs text-mute">{dayLabel(next.date)}</span></span>
        </Link>
      ) : null}

      {n ? (
        <section className="card card-pad mb-5">
          <h2 className="section-title mb-4">Ostatnie {n} {n === 1 ? "mecz" : n < 5 ? "mecze" : "meczów"} w tych rozgrywkach</h2>
          <dl className="grid grid-cols-2 gap-5 sm:grid-cols-4">
            <Stat label="Gole strzelone na mecz" value={avg(0)} />
            <Stat label="Gole stracone na mecz" value={avg(1)} />
            <Stat label="Powyżej 2,5 gola" value={pct((g) => g[0] + g[1] > 2.5)} hint="meczów" />
            <Stat label="Obie strzeliły" value={pct((g) => g[0] > 0 && g[1] > 0)} hint="meczów" />
          </dl>
        </section>
      ) : null}

      <div className="grid gap-5 md:grid-cols-2">
        <section><h2 className="section-title mb-2.5">Wyniki</h2>
          {d.results.length ? <div className="card divide-y divide-line overflow-hidden">{d.results.slice(0, 10).map((e) => <GameLine key={e.id} g={asGame(e)} teamId={id} href={`/mecz/${league}/${e.id}`} sub="" />)}</div> : <Empty>Brak rozegranych meczów w tych rozgrywkach.</Empty>}
        </section>
        <section><h2 className="section-title mb-2.5">Terminarz</h2>
          {d.fixtures.length ? <div className="card divide-y divide-line overflow-hidden">{d.fixtures.slice(0, 10).map((e) => <GameLine key={e.id} g={asGame(e)} href={`/mecz/${league}/${e.id}`} sub="" />)}</div> : <Empty>Brak zaplanowanych meczów w tych rozgrywkach.</Empty>}
        </section>
      </div>

      {d.near.length ? (
        <section className="mt-5">
          <div className="mb-2.5 flex items-center justify-between"><h2 className="section-title">Miejsce w tabeli</h2><Link href={`/liga/${league}`} className="text-sm font-semibold text-accent">Cała tabela</Link></div>
          <StandingsTable compact league={league} group={{ name: "Tabela", rows: d.near }} highlight={[id]} />
        </section>
      ) : null}
    </>
  );
}
