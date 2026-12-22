"use client";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { useApp } from "@/components/providers";
import { usePoll } from "@/lib/hooks";
import { LeagueGroup, MatchRow } from "@/components/match-row";
import { Empty, ErrorBox, Freshness, PageHeader, Skeleton } from "@/components/ui";
import { dayLabel } from "@/lib/format";
import { LEAGUE_BY_ID } from "@/lib/leagues";
import type { MatchEvent } from "@/lib/types";

type Res = { events: MatchEvent[]; errors: string[]; updatedAt: string };
type Range = "day" | "results";

const localDay = (iso: string) => new Date(iso).toLocaleDateString("sv-SE");

export default function MatchesPage() {
  return <Suspense fallback={<Skeleton rows={6} />}><Matches /></Suspense>;
}

function Matches() {
  const { settings } = useApp();
  const sp = useSearchParams();
  const router = useRouter();
  const [range, setRange] = useState<Range>("day");
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => new Date(Date.now() + i * 86400_000)), []);
  const [day, setDay] = useState(() => localDay(new Date().toISOString()));
  const [league, setLeagueState] = useState(sp.get("liga") ?? "all");
  useEffect(() => setLeagueState(sp.get("liga") ?? "all"), [sp]);
  const setLeague = (l: string) => {
    setLeagueState(l);
    router.replace(l === "all" ? "/mecze" : `/mecze?liga=${l}`, { scroll: false });
  };
  const [q, setQ] = useState("");
  const [withOdds, setWithOdds] = useState(false);
  const view = range === "results" ? "results" : "all";
  const poll = usePoll<Res>(`/api/events?view=${view}`, range === "day" && day === localDay(new Date().toISOString()) ? settings.refreshSeconds * 1000 : 120_000);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (poll.data?.events ?? []).filter((e) => {
      // mecz trwający po północy zostaje na liście „Dziś”
      if (range === "day" && localDay(e.date) !== day && !(e.state === "in" && day === localDay(new Date().toISOString()))) return false;
      if (league !== "all" && e.league !== league) return false;
      if (withOdds && !e.odds?.home) return false;
      if (needle && !`${e.home.name} ${e.away.name}`.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [poll.data, range, day, league, q, withOdds]);

  const groups = useMemo(() => {
    const m = new Map<string, MatchEvent[]>();
    for (const e of list) {
      const k = range === "results" ? `${dayLabel(e.date)}|${e.league}` : `|${e.league}`;
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(e);
    }
    return [...m.entries()];
  }, [list, range]);

  const leaguesPresent = [...new Set((poll.data?.events ?? []).map((e) => e.league))];

  return (
    <>
      <PageHeader title="Mecze" sub="Prawdziwe spotkania i kursy bukmacherów. Kliknij mecz, aby zobaczyć wszystkie zakłady." right={<Freshness updatedAt={poll.updatedAt} error={poll.error} loading={poll.loading} onReload={poll.reload} />} />
      <div className="mb-4 flex flex-col gap-3">
        <div className="no-bar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0" role="tablist" aria-label="Dzień">
          <button role="tab" aria-selected={range === "results"} onClick={() => setRange("results")} className={`day ${range === "results" ? "day-on" : ""}`}><span>Wyniki</span><b className="text-[13px] leading-6">3 dni</b></button>
          {days.map((d, i) => {
            const k = localDay(d.toISOString()), on = range === "day" && k === day;
            const n = (poll.data?.events ?? []).filter((e) => localDay(e.date) === k && (league === "all" || e.league === league)).length;
            return (
              <button key={k} role="tab" aria-selected={on} onClick={() => { setRange("day"); setDay(k); }} className={`day ${on ? "day-on" : ""}`}>
                <span>{i === 0 ? "Dziś" : i === 1 ? "Jutro" : d.toLocaleDateString("pl-PL", { weekday: "short" })}</span>
                <b className="num text-xl leading-6">{d.getDate()}</b>
                <i className={`h-1 w-1 rounded-full ${n ? (on ? "bg-accent-ink" : "bg-accent") : "bg-transparent"}`} aria-hidden />
              </button>
            );
          })}
        </div>
        <label className="relative w-full max-w-md">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mute" />
          <input className="input pl-9" placeholder="Szukaj drużyny" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Szukaj drużyny" />
        </label>
      </div>
      <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
        <button className={`chip ${league === "all" ? "chip-on" : ""}`} onClick={() => setLeague("all")}>Wszystkie ligi</button>
        {leaguesPresent.map((l) => (
          <button key={l} className={`chip ${league === l ? "chip-on" : ""}`} onClick={() => setLeague(l)}>{LEAGUE_BY_ID[l]?.name ?? l}</button>
        ))}
        <button className={`chip ${withOdds ? "chip-on" : ""}`} onClick={() => setWithOdds(!withOdds)}>Tylko z kursami</button>
      </div>

      {poll.data?.errors?.length ? <ErrorBox>Część źródeł nie odpowiedziała: {poll.data.errors.slice(0, 3).join(" · ")}</ErrorBox> : null}
      {poll.error && !poll.data ? <ErrorBox>Nie udało się pobrać meczów: {poll.error}</ErrorBox> : null}

      {poll.loading && !poll.data ? <Skeleton rows={6} /> : !groups.length ? (
        <Empty>W tym dniu nie ma meczów z wybranych lig. Kropka pod datą oznacza dzień z meczami.</Empty>
      ) : (
        <div className="space-y-4">
          {groups.map(([k, evs]) => {
            const [day] = k.split("|");
            const lg = evs[0];
            return (
              <LeagueGroup key={k} league={lg.league} logo={lg.leagueLogo} right={day ? <span className="capitalize">{day}</span> : `${evs.length} ${evs.length === 1 ? "mecz" : evs.length < 5 ? "mecze" : "meczów"}`}>
                {evs.map((e) => <MatchRow key={e.id} e={e} />)}
              </LeagueGroup>
            );
          })}
        </div>
      )}
    </>
  );
}
