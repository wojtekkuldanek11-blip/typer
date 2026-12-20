"use client";
import Link from "next/link";
import { use, useEffect, useMemo, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { usePoll } from "@/lib/hooks";
import { useApp } from "@/components/providers";
import { OddsButton, slipItem } from "@/components/match-row";
import { Empty, ErrorBox, Freshness, LiveDot, Skeleton, Tabs, TeamLogo } from "@/components/ui";
import { dayLabel, fmtTime } from "@/lib/format";
import type { Market, MatchDetail, MatchEvent } from "@/lib/types";

type Bundle = { event: MatchEvent; detail: MatchDetail | null; markets: Market[]; marketsNote: string | null; updatedAt: string };
type Tab = "bets" | "timeline" | "stats" | "lineups";

export default function MatchPage({ params }: { params: Promise<{ league: string; id: string }> }) {
  const { league, id } = use(params);
  const { settings } = useApp();
  const [tab, setTab] = useState<Tab>("bets");
  const [interval, setIntervalMs] = useState(60_000);
  const poll = usePoll<Bundle>(`/api/match/${league}/${id}`, interval);
  const b = poll.data;
  const state = b?.event.state;
  useEffect(() => {
    setIntervalMs(state === "in" ? settings.refreshSeconds * 1000 : 60_000);
  }, [state, settings.refreshSeconds]);

  if (poll.loading && !b) return <Skeleton rows={6} />;
  if (!b) return <ErrorBox>Nie udało się wczytać meczu: {poll.error}</ErrorBox>;
  const e = b.event;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link href="/mecze" className="flex items-center gap-1.5 text-sm text-mute hover:text-ink"><ArrowLeft size={16} /> Mecze</Link>
        <Freshness updatedAt={poll.updatedAt} error={poll.error} loading={poll.loading} onReload={poll.reload} />
      </div>

      <section className="card card-pad mb-4">
        <div className="mb-4 flex items-center justify-between text-xs text-mute">
          <span>{e.leagueName}{e.venue ? ` · ${e.venue}` : ""}</span>
          {e.state === "in" ? <span className="font-bold text-live"><LiveDot />{e.clock || e.statusDetail}</span> :
            e.state === "pre" ? <span className="capitalize">{dayLabel(e.date)} · {fmtTime(e.date)}</span> :
            <span className="font-semibold">{e.statusDetail}</span>}
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-4">
          <TeamBlock name={e.home.name} logo={e.home.logo} form={e.home.form} />
          <div className="text-center">
            {e.state === "pre" ? <div className="num text-3xl font-bold text-mute">{fmtTime(e.date)}</div> :
              <div key={`${e.home.score}-${e.away.score}`} className="num animate-flash rounded-lg px-3 text-4xl font-bold sm:text-5xl">{e.home.score ?? 0}:{e.away.score ?? 0}</div>}
            {b.detail?.halftime && e.state !== "pre" ? <div className="mt-1 text-xs text-mute">do przerwy {b.detail.halftime.home}:{b.detail.halftime.away}</div> : null}
          </div>
          <TeamBlock name={e.away.name} logo={e.away.logo} form={e.away.form} />
        </div>
      </section>

      <div className="mb-4">
        <Tabs value={tab} onChange={setTab} items={[
          { id: "bets", label: `Zakłady${b.markets.length ? ` (${b.markets.length})` : ""}` },
          { id: "timeline", label: "Przebieg" },
          { id: "stats", label: "Statystyki" },
          { id: "lineups", label: "Składy" },
        ]} />
      </div>

      {tab === "bets" ? <Markets b={b} /> : null}
      {tab === "timeline" ? <Timeline b={b} /> : null}
      {tab === "stats" ? <Stats b={b} /> : null}
      {tab === "lineups" ? <Lineups b={b} /> : null}
    </>
  );
}

function TeamBlock({ name, logo, form }: { name: string; logo: string | null; form?: string }) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-2 text-center">
      <TeamLogo src={logo} size={56} />
      <div className="w-full truncate font-semibold sm:text-lg">{name}</div>
      {form ? (
        <div className="flex gap-1">
          {form.split("").slice(-5).map((r, i) => (
            <span key={i} className={`grid h-5 w-5 place-items-center rounded text-[10px] font-bold ${r === "W" ? "bg-win/20 text-win" : r === "L" ? "bg-loss/20 text-loss" : "bg-panel2 text-mute"}`}>
              {r === "W" ? "Z" : r === "L" ? "P" : "R"}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function Markets({ b }: { b: Bundle }) {
  const [group, setGroup] = useState<string>("Wszystkie");
  const [side, setSide] = useState<"all" | "home" | "away">("all");
  const [q, setQ] = useState("");
  const e = b.event;
  const groups = ["Wszystkie", ...new Set(b.markets.map((m) => m.group))];
  const shown = b.markets.filter((m) => group === "Wszystkie" || m.group === group);

  if (!b.markets.length) return <Empty>{b.marketsNote ?? "Brak zakładów dla tego meczu."}</Empty>;
  return (
    <div className="space-y-3">
      {b.marketsNote ? <ErrorBox>{b.marketsNote}</ErrorBox> : null}
      <div className="flex flex-wrap gap-2">
        {groups.map((g) => <button key={g} className={`chip ${group === g ? "chip-on" : ""}`} onClick={() => setGroup(g)}>{g}</button>)}
      </div>
      {shown.map((m) => {
        const player = m.outcomes.some((o) => o.playerId);
        let outs = m.outcomes;
        if (player) {
          outs = outs.filter((o) => (side === "all" || o.teamSide === side || o.pick === "NONE") && (!q || o.label.toLowerCase().includes(q.toLowerCase())));
        }
        return (
          <section key={m.key} className="card overflow-hidden">
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
              <h3 className="text-sm font-semibold">{m.label}</h3>
              <span className="text-[11px] text-mute">Kursy: {m.source}</span>
            </header>
            {player ? (
              <div className="flex flex-wrap gap-2 border-b border-line px-4 py-2">
                {(["all", "home", "away"] as const).map((s) => (
                  <button key={s} className={`chip ${side === s ? "chip-on" : ""}`} onClick={() => setSide(s)}>
                    {s === "all" ? "Obie drużyny" : s === "home" ? e.home.short : e.away.short}
                  </button>
                ))}
                <input className="input !min-h-0 !w-44 !py-1.5 text-xs" placeholder="Zawodnik…" value={q} onChange={(ev) => setQ(ev.target.value)} aria-label="Szukaj zawodnika" />
              </div>
            ) : null}
            <div className={`grid gap-2 p-3 ${player ? "max-h-[420px] grid-cols-[repeat(auto-fill,minmax(170px,1fr))] overflow-y-auto" : m.outcomes.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
              {outs.map((o) => (
                <OddsButton key={o.pick} label={o.label} odds={o.odds} item={slipItem(e, m.key, m.label, o.pick, o.label, o.odds, m.source)} />
              ))}
              {!outs.length ? <p className="col-span-full py-3 text-center text-xs text-mute">Brak pozycji dla filtra.</p> : null}
            </div>
          </section>
        );
      })}
    </div>
  );
}

const TL_ICON: Record<string, string> = { goal: "⚽", "yellow-card": "🟨", "red-card": "🟥", substitution: "⇄" };
const TL_LABEL: Record<string, string> = {
  goal: "Gol", "yellow-card": "Żółta kartka", "red-card": "Czerwona kartka", substitution: "Zmiana",
  kickoff: "Początek meczu", halftime: "Koniec 1. połowy", "start-2nd-half": "Początek 2. połowy",
  "end-regular-time": "Koniec regulaminowego czasu", "end-of-game": "Koniec meczu", "full-time": "Koniec meczu",
  "penalty---saved": "Karny obroniony", "penalty---missed": "Karny niewykorzystany", "own-goal": "Gol samobójczy",
};

function Timeline({ b }: { b: Bundle }) {
  const items = b.detail?.timeline ?? [];
  if (!items.length) return <Empty>{b.event.state === "pre" ? "Przebieg pojawi się po rozpoczęciu meczu." : "Brak danych o przebiegu."}</Empty>;
  const e = b.event;
  return (
    <ol className="card divide-y divide-line">
      {[...items].reverse().map((t, i) => {
        const away = t.teamId === e.away.id;
        const neutral = !t.teamId;
        return (
          <li key={i} className={`flex items-start gap-3 px-4 py-3 ${away ? "flex-row-reverse text-right" : ""} ${neutral ? "justify-center bg-panel2/40 text-center" : ""}`}>
            <span className="num w-12 flex-none pt-0.5 text-xs text-mute">{t.minute}</span>
            <div className="min-w-0">
              <div className="text-sm font-semibold">{TL_ICON[t.type] ? `${TL_ICON[t.type]} ` : ""}{TL_LABEL[t.type] ?? t.type}{t.player ? ` · ${t.player}` : ""}</div>
              {t.text && !neutral ? <div className="mt-0.5 text-xs text-mute">{t.text}</div> : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function Stats({ b }: { b: Bundle }) {
  const st = b.detail?.teamStats ?? [];
  if (!st.length) return <Empty>Statystyki pojawią się w trakcie meczu.</Empty>;
  return (
    <div className="card card-pad space-y-4">
      <div className="flex justify-between text-sm font-semibold"><span>{b.event.home.short}</span><span>{b.event.away.short}</span></div>
      {st.map((s) => {
        const sum = s.homeNum + s.awayNum || 1;
        return (
          <div key={s.label}>
            <div className="mb-1 flex justify-between text-sm">
              <span className="num font-semibold">{s.home}</span>
              <span className="text-xs text-mute">{s.label}</span>
              <span className="num font-semibold">{s.away}</span>
            </div>
            <div className="flex h-1.5 gap-1">
              <div className="flex flex-1 justify-end overflow-hidden rounded-full bg-panel2"><div className="h-full rounded-full bg-accent" style={{ width: `${(s.homeNum / sum) * 100}%` }} /></div>
              <div className="flex-1 overflow-hidden rounded-full bg-panel2"><div className="h-full rounded-full bg-mute" style={{ width: `${(s.awayNum / sum) * 100}%` }} /></div>
            </div>
          </div>
        );
      })}
      <p className="text-[11px] text-mute">Źródło: ESPN.</p>
    </div>
  );
}

function Lineups({ b }: { b: Bundle }) {
  const ls = b.detail?.lineups ?? [];
  const e = b.event;
  const ordered = useMemo(() => [e.home.id, e.away.id].map((id) => ls.find((l) => l.teamId === id)).filter(Boolean) as MatchDetail["lineups"], [ls, e]);
  if (!ordered.length || !ordered.some((l) => l.players.some((p) => p.starter))) return <Empty>Składy ogłaszane są zwykle godzinę przed meczem.</Empty>;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {ordered.map((l) => {
        const team = l.teamId === e.home.id ? e.home : e.away;
        const starters = l.players.filter((p) => p.starter);
        const bench = l.players.filter((p) => !p.starter);
        return (
          <section key={l.teamId} className="card overflow-hidden">
            <header className="flex items-center gap-2 border-b border-line px-4 py-2.5 text-sm font-semibold">
              <TeamLogo src={team.logo} size={18} /> {team.name}
              {l.formation ? <span className="ml-auto text-xs font-normal text-mute">{l.formation}</span> : null}
            </header>
            <PlayerList title="Pierwszy skład" players={starters} />
            <PlayerList title="Rezerwowi" players={bench} />
          </section>
        );
      })}
    </div>
  );
}

function PlayerList({ title, players }: { title: string; players: MatchDetail["lineups"][number]["players"] }) {
  if (!players.length) return null;
  return (
    <div>
      <div className="bg-panel2/50 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-mute">{title}</div>
      <ul className="divide-y divide-line">
        {players.map((p) => (
          <li key={p.id} className="flex items-center gap-2 px-4 py-2 text-sm">
            <span className="w-9 flex-none text-xs text-mute">{p.position}</span>
            <span className={`truncate ${!p.played ? "text-mute" : ""}`}>{p.name}</span>
            <span className="ml-auto flex gap-1.5 text-xs">
              {p.stats.totalGoals ? <span>⚽{p.stats.totalGoals > 1 ? `×${p.stats.totalGoals}` : ""}</span> : null}
              {p.stats.goalAssists ? <span className="text-accent">A{p.stats.goalAssists > 1 ? `×${p.stats.goalAssists}` : ""}</span> : null}
              {p.stats.yellowCards ? <span className="inline-block h-3.5 w-2.5 rounded-sm bg-warn" /> : null}
              {p.stats.redCards ? <span className="inline-block h-3.5 w-2.5 rounded-sm bg-loss" /> : null}
              {p.subbedIn && !p.starter ? <span className="text-win">↑</span> : null}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
