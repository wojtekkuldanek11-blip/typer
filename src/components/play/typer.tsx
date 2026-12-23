"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, Target } from "lucide-react";
import { Avatar, Place, Section } from "@/components/group-ui";
import { Empty, ErrorBox, Flag, Skeleton, TeamLogo } from "@/components/ui";
import { dayLabel, fmtTime, plural } from "@/lib/format";
import { LEAGUES, LEAGUE_BY_ID, LEAGUE_GROUPS, leagueGroup } from "@/lib/leagues";
import type { RoundMatch, RoundView, TyperData } from "@/lib/play-types";
import { usePlay } from "./use-play";

type Draft = Record<string, { h: string; a: string }>;
const points = (n: number) => plural(n, "punkt", "punkty", "punktów");

export function Typer({ group }: { group: string }) {
  const { data: d, error, act, busy } = usePlay<TyperData>(group, "typer");
  const [league, setLeague] = useState("mix");
  if (error && !d) return <ErrorBox>{error}</ErrorBox>;
  if (!d) return <Skeleton rows={5} />;
  const today = new Date().toLocaleDateString("sv-SE");
  const day = d.rounds.find((r) => r.kind === "day" && r.day === today);
  const open = d.rounds.filter((r) => r.kind === "round" && !r.done);
  const old = d.rounds.filter((r) => r !== day && !open.includes(r) && r.table.length);
  return (
    <>
      {day ? <MatchOfDay r={day} act={act} busy={busy} members={d.members} /> : <div className="card mt-5 p-5 text-sm text-mute">Dziś nie ma już meczu dnia: w Waszych głównych ligach nic się dziś nie zaczyna. Nowy pojawi się jutro sam.</div>}

      {open.map((r) => <Round key={r.id} r={r} act={act} busy={busy} members={d.members} />)}

      <Section title="Ranking typerów">
        {d.ranking.length ? (
          <ol className="card divide-y divide-line overflow-hidden">
            {d.ranking.map((x, i) => (
              <li key={x.userId} className={`flex items-center gap-3 px-4 py-3 ${x.me ? "bg-accent/[0.05]" : ""}`}>
                <Place n={i + 1} /><Avatar nick={x.nick} avatar={x.avatar} size={34} ring={x.me} />
                <span className="min-w-0 flex-1"><span className="block truncate font-bold">{x.nick}</span><span className="block text-xs text-mute">dokładnych: {x.exact}, trafionych: {x.hits} z {x.tips}</span></span>
                <span className="num text-2xl font-bold leading-none">{x.points}</span>
              </li>
            ))}
          </ol>
        ) : <Empty>Ranking ruszy po pierwszym rozstrzygniętym meczu.</Empty>}
        <p className="mt-2 text-xs text-mute">3 punkty za dokładny wynik, 1 za zwycięzcę albo remis. Liczy się wynik po 90 minutach.</p>
      </Section>

      <Section title="Nowa kolejka">
        <form className="card card-pad flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={(e) => { e.preventDefault(); act({ action: "round", league }, "Kolejka gotowa. Wpisz swoje wyniki!"); }}>
          <label className="flex-1"><span className="label">Mecze z</span>
            <select className="field h-12" value={league} onChange={(e) => setLeague(e.target.value)}><option value="mix">Hity tygodnia z różnych lig</option>{LEAGUE_GROUPS.filter((g) => g !== "Superpuchary").map((g) => <optgroup key={g} label={g}>{LEAGUES.filter((l) => leagueGroup(l.id) === g).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</optgroup>)}</select>
          </label>
          <button className="btn-primary !min-h-[48px]" disabled={busy}><Target size={17} /> {busy ? "Wybieram mecze…" : "Utwórz kolejkę"}</button>
        </form>
        <p className="mt-2 text-xs text-mute">Aplikacja bierze najbliższe mecze, najwyżej 10. Wszyscy w grupie typują te same.</p>
      </Section>

      {old.length ? <Section title="Zakończone"><div className="space-y-3">{old.slice(0, 12).map((r) => <OldRound key={r.id} r={r} />)}</div></Section> : null}
    </>
  );
}

function useDraft(r: RoundView) {
  const [draft, setDraft] = useState<Draft>({});
  // świeże dane nie nadpisują tego, co ktoś właśnie wpisuje
  useEffect(() => setDraft((d) => ({ ...Object.fromEntries(r.matches.filter((m) => m.mine).map((m) => [m.event_id, { h: String(m.mine!.h), a: String(m.mine!.a) }])), ...d })), [r]);
  const set = (id: string, k: "h" | "a", v: string) => setDraft((d) => ({ ...d, [id]: { ...(d[id] ?? { h: "", a: "" }), [k]: v.replace(/\D/g, "").slice(0, 2) } }));
  const tips = r.matches.filter((m) => !m.locked).flatMap((m) => { const x = draft[m.event_id]; return x && x.h !== "" && x.a !== "" && Number(x.h) <= 20 && Number(x.a) <= 20 ? [{ event_id: m.event_id, h: Number(x.h), a: Number(x.a) }] : []; });
  const dirty = tips.some((t) => { const m = r.matches.find((x) => x.event_id === t.event_id)!.mine; return !m || m.h !== t.h || m.a !== t.a; });
  return { draft, set, tips, dirty };
}

const Inputs = ({ m, draft, set }: { m: RoundMatch; draft: Draft; set: (id: string, k: "h" | "a", v: string) => void }) => (
  <span className="flex items-center gap-1.5">
    {(["h", "a"] as const).map((k, i) => <span key={k} className="contents">{i ? <span className="num text-xl text-mute">:</span> : null}<input className="score-in" inputMode="numeric" value={draft[m.event_id]?.[k] ?? ""} onChange={(e) => set(m.event_id, k, e.target.value)} onFocus={(e) => e.target.select()} aria-label={`Gole: ${k === "h" ? m.home : m.away}`} /></span>)}
  </span>
);
const Result = ({ m }: { m: RoundMatch }) => <span className="num text-2xl font-bold">{!m.result ? <Link href={`/mecz/${m.league}/${m.event_id}`} className="text-sm text-live">na żywo</Link> : "void" in m.result ? <span className="text-sm text-warn">nie odbył się</span> : `${m.result.h}:${m.result.a}`}</span>;

function Tips({ m }: { m: RoundMatch }) {
  if (!m.locked) return null;
  return m.tips.length ? (
    <ul className="flex flex-wrap gap-1.5">
      {m.tips.map((t) => <li key={t.userId} className={`flex items-center gap-1.5 rounded-full py-1 pl-1 pr-2.5 text-xs font-semibold ${t.points === 3 ? "bg-accent text-accent-ink" : t.points === 1 ? "bg-win/15 text-win" : "bg-panel2 text-mute"}`}><Avatar nick={t.nick} avatar={t.avatar} size={20} />{t.nick} <span className="num text-sm">{t.h}:{t.a}</span>{t.points ? <span>+{t.points}</span> : null}</li>)}
    </ul>
  ) : <p className="text-xs text-mute">Nikt nie typował tego meczu.</p>;
}

function MatchOfDay({ r, act, busy, members }: { r: RoundView; act: (b: object, ok?: string) => Promise<boolean>; busy: boolean; members: number }) {
  const m = r.matches[0], { draft, set, tips, dirty } = useDraft(r);
  return (
    <section className="relative mt-5 overflow-hidden rounded-2xl border border-accent/25 bg-gradient-to-br from-[#16240c] via-panel to-panel p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3"><h2 className="display text-[26px]">Mecz dnia</h2><span className="flex items-center gap-2 text-xs font-semibold text-mute"><Flag code={LEAGUE_BY_ID[m.league]?.flag} size={11} />{m.league_name}</span></div>
      <div className="mx-auto mt-5 grid max-w-lg grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 text-center">
        <span className="flex flex-col items-center gap-2"><TeamLogo src={m.home_logo} size={56} /><b className="w-full truncate text-sm">{m.home}</b></span>
        <span>{m.locked ? <Result m={m} /> : <Inputs m={m} draft={draft} set={set} />}<span className="mt-2 block text-xs text-mute">{dayLabel(m.kickoff)} {fmtTime(m.kickoff)}</span></span>
        <span className="flex flex-col items-center gap-2"><TeamLogo src={m.away_logo} size={56} /><b className="w-full truncate text-sm">{m.away}</b></span>
      </div>
      <div className="mt-5 flex flex-col items-center gap-3">
        {m.locked ? <Tips m={m} /> : <><button className="btn-primary min-w-[200px]" disabled={busy || !dirty} onClick={() => act({ action: "tips", round: r.id, tips }, "Typ zapisany")}>{m.mine && !dirty ? <><Check size={16} /> Typ zapisany</> : "Zapisz typ"}</button><p className="text-xs text-mute">Typowało {m.given} z {members}. Typy innych zobaczysz po pierwszym gwizdku.</p></>}
      </div>
    </section>
  );
}

function Round({ r, act, busy, members }: { r: RoundView; act: (b: object, ok?: string) => Promise<boolean>; busy: boolean; members: number }) {
  const { draft, set, tips, dirty } = useDraft(r);
  const free = r.matches.filter((m) => !m.locked).length;
  return (
    <Section title={r.title} right={r.table.some((t) => t.points) ? <span className="text-xs font-semibold text-mute">prowadzi {r.table[0].nick}, {r.table[0].points} pkt</span> : null}>
      <div className="card overflow-hidden">
        <ul className="divide-y divide-line">
          {r.matches.map((m) => (
            <li key={m.event_id} className="px-4 py-3">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                <Link href={`/mecz/${m.league}/${m.event_id}`} className="min-w-0 space-y-1.5 text-sm font-bold">
                  <span className="flex items-center gap-2"><TeamLogo src={m.home_logo} size={20} /><span className="truncate">{m.home}</span></span>
                  <span className="flex items-center gap-2"><TeamLogo src={m.away_logo} size={20} /><span className="truncate">{m.away}</span></span>
                  <span className="block text-xs font-medium text-mute">{dayLabel(m.kickoff)} {fmtTime(m.kickoff)}{m.locked ? "" : `, typowało ${m.given} z ${members}`}</span>
                </Link>
                {m.locked ? <Result m={m} /> : <Inputs m={m} draft={draft} set={set} />}
              </div>
              {m.locked ? <div className="mt-2.5"><Tips m={m} /></div> : null}
            </li>
          ))}
        </ul>
        {free ? <div className="border-t border-line p-3"><button className="btn-primary w-full" disabled={busy || !dirty} onClick={() => act({ action: "tips", round: r.id, tips }, `Zapisano typy: ${tips.length}`)}>{dirty ? `Zapisz typy (${tips.length} z ${free})` : tips.length ? "Typy zapisane" : "Wpisz wyniki"}</button></div> : null}
      </div>
    </Section>
  );
}

function OldRound({ r }: { r: RoundView }) {
  return (
    <details className="card group overflow-hidden">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 [&::-webkit-details-marker]:hidden"><span className="min-w-0 truncate font-bold">{r.kind === "day" ? `Mecz dnia: ${r.matches[0].home} – ${r.matches[0].away}` : r.title}</span><span className="flex-none text-sm text-mute">{r.table[0]?.points ? <><b className="text-ink">{r.table[0].nick}</b> {r.table[0].points} {points(r.table[0].points)}</> : "nikt nie trafił"}</span></summary>
      <ul className="divide-y divide-line border-t border-line">{r.matches.map((m) => <li key={m.event_id} className="space-y-2 px-4 py-3"><div className="flex items-center justify-between gap-3 text-sm"><span className="min-w-0 truncate font-semibold">{m.home} – {m.away}</span><Result m={m} /></div><Tips m={m} /></li>)}</ul>
    </details>
  );
}
