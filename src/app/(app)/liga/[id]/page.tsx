"use client";
import Link from "next/link";
import { use, useMemo, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { StandingsTable } from "@/components/football";
import { MatchRow } from "@/components/match-row";
import { Empty, ErrorBox, Flag, Freshness, LeagueMark, Skeleton, Tabs, TeamLogo } from "@/components/ui";
import { dayLabel } from "@/lib/format";
import { usePoll } from "@/lib/hooks";
import { LEAGUE_BY_ID } from "@/lib/leagues";
import type { MatchEvent, StandingGroup } from "@/lib/types";

type Res = { name: string; country: string; logo: string | null; table: StandingGroup[]; fixtures: MatchEvent[]; results: MatchEvent[]; errors: string[] };
type Tab = "table" | "fixtures" | "results" | "scorers";

export default function LeaguePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const p = usePoll<Res>(`/api/league/${id}`, 120_000);
  const cup = !!LEAGUE_BY_ID[id]?.cup;
  const [tab, setTab] = useState<Tab>(cup ? "fixtures" : "table");
  const d = p.data, l = LEAGUE_BY_ID[id];
  if (!l) return <ErrorBox>Nie ma takiej ligi.</ErrorBox>;
  return (
    <>
      <div className="mb-3 flex items-center justify-between">
        <Link href="/ligi" className="flex items-center gap-1.5 text-sm text-mute hover:text-ink"><ArrowLeft size={16} /> Ligi</Link>
        <Freshness updatedAt={p.updatedAt} error={p.error} loading={p.loading} onReload={p.reload} />
      </div>
      <header className="card relative mb-5 flex items-center gap-4 overflow-hidden p-5">
        <span className="pointer-events-none absolute -right-4 -top-10 opacity-[0.08]" aria-hidden><LeagueMark name={l.name} logo={d?.logo} size={190} /></span>
        <span className="grid h-16 w-16 flex-none place-items-center rounded-2xl bg-panel2"><LeagueMark name={l.name} logo={d?.logo} size={42} /></span>
        <div className="relative min-w-0">
          <h1 className="truncate display pr-2 text-[32px] sm:text-[42px]">{l.name}</h1>
          <p className="mt-1 flex items-center gap-2 text-sm text-mute"><Flag code={l.flag} size={12} /> {l.country}</p>
        </div>
      </header>
      {cup ? <p className="mb-4 text-sm text-mute">Zakłady w pucharach dotyczą 90 minut z doliczonym czasem. Dogrywka i karne się nie liczą.</p> : null}
      <div className="mb-4"><Tabs value={tab} onChange={setTab} items={[...(cup ? [] : [{ id: "table" as const, label: "Tabela" }]), { id: "fixtures", label: "Terminarz" }, { id: "results", label: "Wyniki" }, { id: "scorers", label: "Strzelcy" }]} /></div>
      {p.error && !d ? <ErrorBox>Nie udało się pobrać ligi: {p.error}</ErrorBox> : !d ? <Skeleton rows={8} /> : (
        <div key={tab} className="animate-rise">
          {d.errors.length ? <ErrorBox>{d.errors.slice(0, 2).join(". ")}</ErrorBox> : null}
          {tab === "table" ? (d.table.length ? <div className="space-y-6">{d.table.map((g) => <div key={g.name}>{d.table.length > 1 ? <h2 className="section-title mb-2">{g.name}</h2> : null}<StandingsTable league={id} group={g} /></div>)}</div> : <Empty>ESPN nie podaje teraz tabeli tych rozgrywek.</Empty>) : null}
          {tab === "scorers" ? <Scorers league={id} /> : null}
          {tab === "fixtures" ? <Days list={d.fixtures} empty="Brak zaplanowanych meczów w najbliższych tygodniach." /> : null}
          {tab === "results" ? <Days list={d.results} empty="Brak wyników z ostatnich tygodni." /> : null}
        </div>
      )}
    </>
  );
}

function Days({ list, empty }: { list: MatchEvent[]; empty: string }) {
  const days = useMemo(() => {
    const m = new Map<string, MatchEvent[]>();
    for (const e of list) { const k = new Date(e.date).toLocaleDateString("sv-SE"); m.set(k, [...(m.get(k) ?? []), e]); }
    return [...m.values()];
  }, [list]);
  if (!days.length) return <Empty>{empty}</Empty>;
  return (
    <div className="space-y-4">
      {days.map((evs) => (
        <section key={evs[0].id}>
          <h2 className="mb-2 text-sm font-bold first-letter:uppercase">{dayLabel(evs[0].date)}{evs[0].round ? <span className="ml-2 font-medium text-mute">{evs[0].round}</span> : null}</h2>
          <div className="card overflow-hidden">{evs.map((e) => <MatchRow key={e.id} e={e} />)}</div>
        </section>
      ))}
    </div>
  );
}

type Leader = { id: string; name: string; teamId: string; team: string; logo: string | null; value: number; games: number };
function Scorers({ league }: { league: string }) {
  const p = usePoll<{ goals: Leader[]; assists: Leader[] }>(`/api/league/${league}?part=strzelcy`, 0);
  if (p.error && !p.data) return <ErrorBox>{p.error}</ErrorBox>;
  if (!p.data) return <Skeleton rows={8} />;
  const { goals, assists } = p.data;
  if (!goals.length && !assists.length) return <Empty>ESPN nie podaje strzelców tych rozgrywek.</Empty>;
  const List = ({ title, rows }: { title: string; rows: Leader[] }) => rows.length ? (
    <section>
      <h2 className="section-title mb-3">{title}</h2>
      <ol className="card divide-y divide-line overflow-hidden">
        {rows.slice(0, 20).map((r) => {
          const place = rows.findIndex((x) => x.value === r.value) + 1;
          return (
            <li key={r.id} className="relative flex items-center gap-3 px-4 py-2.5">
              <span className="pointer-events-none absolute inset-y-0 left-0 bg-accent/[0.06]" style={{ width: `${(r.value / rows[0].value) * 100}%` }} aria-hidden />
              <span className={`num relative w-6 text-center text-base font-bold ${place <= 3 ? "text-warn" : "text-mute"}`}>{place}</span>
              <TeamLogo src={r.logo} size={26} className="relative" />
              <span className="relative min-w-0 flex-1"><b className="block truncate text-sm">{r.name}</b><Link href={`/druzyna/${league}/${r.teamId}`} className="block truncate text-xs text-mute hover:text-accent">{r.team}{r.games ? `, meczów: ${r.games}` : ""}</Link></span>
              <span className="num relative text-2xl font-bold leading-none">{r.value}</span>
            </li>
          );
        })}
      </ol>
    </section>
  ) : null;
  return <div className="grid gap-6 lg:grid-cols-2"><List title="Gole" rows={goals} /><List title="Asysty" rows={assists} /></div>;
}
