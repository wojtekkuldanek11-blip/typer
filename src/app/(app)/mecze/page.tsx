"use client";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useApp } from "@/components/providers";
import { usePoll } from "@/lib/hooks";
import { MatchRow } from "@/components/match-row";
import { Empty, ErrorBox, Freshness, PageHeader, Skeleton, Tabs } from "@/components/ui";
import { dayLabel } from "@/lib/format";
import { LEAGUE_BY_ID } from "@/lib/leagues";
import type { MatchEvent } from "@/lib/types";

type Res = { events: MatchEvent[]; errors: string[]; updatedAt: string };
type Range = "today" | "tomorrow" | "week" | "results";

const localDay = (iso: string) => new Date(iso).toLocaleDateString("sv-SE");

export default function MatchesPage() {
  const { settings } = useApp();
  const [range, setRange] = useState<Range>("today");
  const [league, setLeague] = useState("all");
  const [q, setQ] = useState("");
  const [withOdds, setWithOdds] = useState(false);
  const view = range === "results" ? "results" : "all";
  const poll = usePoll<Res>(`/api/events?view=${view}`, range === "today" ? settings.refreshSeconds * 1000 : 120_000);

  const list = useMemo(() => {
    const today = localDay(new Date().toISOString());
    const tomorrow = localDay(new Date(Date.now() + 86400_000).toISOString());
    const needle = q.trim().toLowerCase();
    return (poll.data?.events ?? []).filter((e) => {
      const d = localDay(e.date);
      if (range === "today" && d !== today) return false;
      if (range === "tomorrow" && d !== tomorrow) return false;
      if (range === "week" && (e.state !== "pre" || d < today)) return false;
      if (league !== "all" && e.league !== league) return false;
      if (withOdds && !e.odds?.home) return false;
      if (needle && !`${e.home.name} ${e.away.name}`.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [poll.data, range, league, q, withOdds]);

  const groups = useMemo(() => {
    const m = new Map<string, MatchEvent[]>();
    for (const e of list) {
      const k = range === "week" || range === "results" ? `${dayLabel(e.date)}|${e.league}` : `|${e.league}`;
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(e);
    }
    return [...m.entries()];
  }, [list, range]);

  const leaguesPresent = [...new Set((poll.data?.events ?? []).map((e) => e.league))];

  return (
    <>
      <PageHeader title="Mecze" sub="Prawdziwe spotkania i kursy bukmacherów. Kliknij mecz, aby zobaczyć wszystkie zakłady." right={<Freshness updatedAt={poll.updatedAt} error={poll.error} loading={poll.loading} onReload={poll.reload} />} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Tabs value={range} onChange={setRange} items={[{ id: "today", label: "Dziś" }, { id: "tomorrow", label: "Jutro" }, { id: "week", label: "Nadchodzące" }, { id: "results", label: "Zakończone" }]} />
        <label className="relative min-w-[200px] flex-1">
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
        <Empty>Brak meczów dla wybranych filtrów. Ligi wybierasz w Ustawieniach.</Empty>
      ) : (
        <div className="space-y-4">
          {groups.map(([k, evs]) => {
            const [day] = k.split("|");
            const lg = evs[0];
            return (
              <section key={k} className="card overflow-hidden">
                <header className="flex items-center gap-2 border-b border-line bg-panel2/60 px-3 py-2 text-xs font-semibold">
                  <span>{lg.leagueName}</span>
                  <span className="font-normal text-mute">{LEAGUE_BY_ID[lg.league]?.country}</span>
                  {day ? <span className="ml-auto font-normal capitalize text-mute">{day}</span> : null}
                </header>
                {evs.map((e) => <MatchRow key={e.id} e={e} />)}
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
