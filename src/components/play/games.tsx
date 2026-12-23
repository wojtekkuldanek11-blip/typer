"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Handshake, Swords, Trophy, X } from "lucide-react";
import { useApp, useSlip } from "@/components/providers";
import { Avatar, Section } from "@/components/group-ui";
import { Empty, ErrorBox, Skeleton, TeamLogo } from "@/components/ui";
import { dayLabel, fmtMoney, fmtOdds, fmtTime } from "@/lib/format";
import { usePoll } from "@/lib/hooks";
import { matchScore } from "@/lib/play-logic";
import { pickName, type DuelView, type Person, type SharedView } from "@/lib/play-types";
import type { MatchEvent } from "@/lib/types";
import { usePlay } from "./use-play";

type Act = (b: object, ok?: string, money?: boolean) => Promise<boolean>;
const PICKS = ["1", "X", "2"] as const;

/* ---------------- Pojedynki ---------------- */

export function Duels({ group }: { group: string }) {
  const { data: d, error, act, busy } = usePlay<{ duels: DuelView[]; members: Person[] }>(group, "duels", 30_000);
  if (error && !d) return <ErrorBox>{error}</ErrorBox>;
  if (!d) return <Skeleton rows={4} />;
  const forMe = d.duels.filter((x) => x.status === "waiting" && x.b.me), open = d.duels.filter((x) => (x.status === "waiting" && !x.b.me) || x.status === "accepted"), old = d.duels.filter((x) => x.status === "finished");
  return (
    <>
      {forMe.length ? <Section title="Wyzywają Cię"><div className="grid gap-3 xl:grid-cols-2">{forMe.map((x) => <Duel key={x.id} d={x} act={act} busy={busy} />)}</div></Section> : null}
      <Section title="Rzuć wyzwanie"><NewDuel others={d.members.filter((m) => !m.me)} act={act} busy={busy} /></Section>
      {open.length ? <Section title="Otwarte pojedynki"><div className="grid gap-3 xl:grid-cols-2">{open.map((x) => <Duel key={x.id} d={x} act={act} busy={busy} />)}</div></Section> : null}
      <Section title="Rozstrzygnięte">{old.length ? <div className="grid gap-3 xl:grid-cols-2">{old.map((x) => <Duel key={x.id} d={x} act={act} busy={busy} />)}</div> : <Empty>Tu zobaczysz, kto wygrywał Wasze pojedynki.</Empty>}</Section>
    </>
  );
}

function Duel({ d, act, busy }: { d: DuelView; act: Act; busy: boolean }) {
  const [pick, setPick] = useState<string | null>(null);
  const m = d.match, started = Date.parse(m.kickoff) <= Date.now();
  const Side = ({ p, pick: k, right }: { p: Person; pick: string | null; right?: boolean }) => (
    <div className={`flex min-w-0 flex-col items-center gap-2 text-center ${d.status === "finished" && d.winner && d.winner !== p.userId ? "opacity-45" : ""}`}>
      <span className="relative"><Avatar nick={p.nick} avatar={p.avatar} size={54} ring={d.winner === p.userId} />{d.winner === p.userId ? <Trophy size={20} className={`absolute -top-2 ${right ? "-left-2" : "-right-2"} text-warn`} /> : null}</span>
      <b className={`max-w-full truncate text-sm ${p.me ? "text-accent" : ""}`}>{p.nick}</b>
      <span className="slab bg-panel2 px-4 py-1 text-xs font-bold">{k ? pickName(k, m) : "czeka"}</span>
    </div>
  );
  return (
    <article className={`card overflow-hidden ${d.status === "waiting" && d.b.me ? "!border-warn/40" : ""}`}>
      <Link href={`/mecz/${m.league}/${m.event_id}`} className="flex items-center justify-center gap-2 border-b border-line px-4 py-3 text-sm font-bold hover:text-accent"><TeamLogo src={m.home_logo} size={20} /><span className="truncate">{m.home} – {m.away}</span><TeamLogo src={m.away_logo} size={20} /></Link>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 px-4 py-5">
        <Side p={d.a} pick={d.pickA} />
        <div className="text-center"><div className="display text-[26px] text-mute">VS</div><div className="num mt-1 text-lg font-bold text-warn">{fmtMoney(d.stake * 2)}</div><div className="text-[11px] text-mute">w puli</div></div>
        <Side p={d.b} pick={d.pickB} right />
      </div>
      <p className="border-t border-line px-4 py-2.5 text-center text-xs text-mute">
        {d.status === "finished" ? (d.winner ? `Wynik ${d.note}` : `${d.note}. Nikt nie trafił, stawki wróciły.`) : `${dayLabel(m.kickoff)} ${fmtTime(m.kickoff)}${d.status === "accepted" ? (started ? ", mecz trwa" : ", przyjęty") : ", czeka na odpowiedź"}`}
      </p>
      {d.status === "waiting" && d.b.me ? (
        <div className="border-t border-line p-4">
          <p className="mb-2 text-sm">Wybierz inny wynik niż {d.a.nick}. Z Twojego konta zejdzie {fmtMoney(d.stake)}.</p>
          <div className="grid grid-cols-3 gap-2">{PICKS.map((k) => <button key={k} disabled={k === d.pickA} aria-pressed={pick === k} onClick={() => setPick(k)} className={`chip justify-center !rounded-xl disabled:opacity-30 ${pick === k ? "chip-on" : ""}`}><span className="truncate">{pickName(k, m)}</span></button>)}</div>
          <div className="mt-3 flex gap-2"><button className="btn-primary flex-1" disabled={!pick || busy} onClick={() => act({ action: "duelAnswer", duel: d.id, pick }, "Pojedynek przyjęty. Powodzenia!", true)}>Przyjmuję</button><button className="btn-ghost" disabled={busy} onClick={() => act({ action: "duelAnswer", duel: d.id, pick: null }, "Pojedynek odrzucony")}>Odrzuć</button></div>
        </div>
      ) : d.status === "waiting" && d.a.me ? <div className="border-t border-line p-3"><button className="btn-ghost w-full" disabled={busy} onClick={() => act({ action: "duelAnswer", duel: d.id, pick: null }, "Wycofano, stawka wróciła", true)}><X size={15} /> Wycofaj</button></div> : null}
    </article>
  );
}

function NewDuel({ others, act, busy }: { others: Person[]; act: Act; busy: boolean }) {
  const { balance } = useApp();
  const up = usePoll<{ events: MatchEvent[] }>("/api/events?view=upcoming", 300_000);
  const [q, setQ] = useState("");
  const [ev, setEv] = useState<MatchEvent | null>(null);
  const [who, setWho] = useState<string | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [stake, setStake] = useState("100");
  const list = useMemo(() => (up.data?.events ?? []).filter((e) => Date.parse(e.date) > Date.now() + 5 * 60_000 && (q.trim().length < 2 || matchScore(q, e.home.name) || matchScore(q, e.away.name))).slice(0, 8), [up.data, q]);
  if (!others.length) return <Empty>W grupie nie ma jeszcze nikogo poza Tobą. Zaproś kogoś przyciskiem na górze.</Empty>;
  const opponent = who ?? (others.length === 1 ? others[0].userId : null), s = Number(stake.replace(",", ".")) || 0;
  const send = async () => {
    if (await act({ action: "duel", opponent, league: ev!.league, eventId: ev!.id, pick, stake: s }, "Wyzwanie wysłane", true)) { setEv(null); setPick(null); }
  };
  return (
    <div className="card card-pad">
      {!ev ? (
        <>
          <label className="label" htmlFor="duel-q">Wybierz mecz</label>
          <input id="duel-q" className="field h-12 text-[16px]" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Szukaj drużyny albo wybierz z listy" />
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {list.map((e) => <li key={e.id}><button onClick={() => setEv(e)} className="flex w-full items-center gap-2.5 rounded-xl bg-panel2/60 px-3 py-2.5 text-left text-sm font-bold transition-colors hover:bg-panel2"><TeamLogo src={e.home.logo} size={22} /><TeamLogo src={e.away.logo} size={22} className="-ml-3" /><span className="min-w-0 flex-1"><span className="block truncate">{e.home.short} – {e.away.short}</span><span className="block text-xs font-medium text-mute">{dayLabel(e.date)} {fmtTime(e.date)}</span></span></button></li>)}
          </ul>
          {up.data && !list.length ? <p className="py-4 text-center text-sm text-mute">{q ? "Nie ma takiego meczu w najbliższych 7 dniach." : "W najbliższych 7 dniach nie ma meczów w Twoich ligach."}</p> : null}
          {!up.data ? <div className="mt-3"><Skeleton rows={2} /></div> : null}
        </>
      ) : (
        <div className="space-y-5">
          <div className="flex items-center gap-3"><TeamLogo src={ev.home.logo} size={34} /><span className="min-w-0 flex-1"><b className="block truncate">{ev.home.name} – {ev.away.name}</b><span className="text-xs text-mute">{dayLabel(ev.date)} {fmtTime(ev.date)}</span></span><TeamLogo src={ev.away.logo} size={34} /><button className="btn-ghost !min-h-[38px] text-xs" onClick={() => { setEv(null); setPick(null); }}>Inny</button></div>
          <div><span className="label">Stawiasz na</span><div className="grid grid-cols-3 gap-2">{PICKS.map((k) => <button key={k} aria-pressed={pick === k} onClick={() => setPick(k)} className={`chip !min-h-[46px] justify-center !rounded-xl ${pick === k ? "chip-on" : ""}`}><span className="truncate">{k === "1" ? ev.home.short : k === "2" ? ev.away.short : "Remis"}</span></button>)}</div></div>
          {others.length > 1 ? <div><span className="label">Przeciwnik</span><div className="flex flex-wrap gap-2">{others.map((o) => <button key={o.userId} aria-pressed={opponent === o.userId} onClick={() => setWho(o.userId)} className={`chip !min-h-[44px] !pl-1.5 ${opponent === o.userId ? "chip-on" : ""}`}><Avatar nick={o.nick} avatar={o.avatar} size={30} />{o.nick}</button>)}</div></div> : null}
          <div><label className="label" htmlFor="duel-stake">Stawka od każdego</label><input id="duel-stake" inputMode="decimal" className="field num h-12 text-xl font-bold" value={stake} onChange={(e) => setStake(e.target.value)} /></div>
          <button className="btn-primary w-full" disabled={busy || !pick || !opponent || !(s > 0) || (balance !== null && s > balance)} onClick={send}><Swords size={17} /> {balance !== null && s > balance ? "Za mało monet" : `Wyzwij, pula ${fmtMoney(s * 2)}`}</button>
          <p className="text-xs text-mute">Przeciwnik wybiera inny wynik. Kto trafi, bierze wszystko, a gdy nie trafi nikt, stawki wracają. Liczy się 90 minut. Bez podatków.</p>
        </div>
      )}
    </div>
  );
}

/* ---------------- Wspólny kupon ---------------- */

export function Shared({ group }: { group: string }) {
  const { data: d, error, act, busy } = usePlay<{ slips: SharedView[] }>(group, "shared", 30_000);
  const [title, setTitle] = useState("");
  const [stake, setStake] = useState("50");
  if (error && !d) return <ErrorBox>{error}</ErrorBox>;
  if (!d) return <Skeleton rows={4} />;
  const s = Number(stake.replace(",", ".")) || 0;
  return (
    <>
      <p className="mt-5 text-sm text-mute">Każdy dorzuca jeden typ i tyle samo monet. Każda osoba dostaje swoją część tego samego kuponu, więc wygrana dzieli się po równo.</p>
      <div className="mt-4 space-y-4">{d.slips.map((x) => <SharedCard key={x.id} s={x} act={act} busy={busy} />)}</div>
      <Section title="Nowy wspólny kupon">
        <form className="card card-pad flex flex-col gap-4 sm:flex-row sm:items-end" onSubmit={async (e) => { e.preventDefault(); if (await act({ action: "shared", title: title.trim() || "Razem po wygraną", stake: s }, "Kupon otwarty. Dorzuć swój typ.")) setTitle(""); }}>
          <label className="flex-[2]"><span className="label">Nazwa</span><input className="field h-12 text-[16px]" maxLength={40} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Razem po wygraną" /></label>
          <label className="flex-1"><span className="label">Od osoby</span><input className="field num h-12 text-lg" inputMode="decimal" value={stake} onChange={(e) => setStake(e.target.value)} /></label>
          <button className="btn-primary !min-h-[48px]" disabled={busy || !(s > 0)}><Handshake size={17} /> Otwórz kupon</button>
        </form>
      </Section>
    </>
  );
}

function SharedCard({ s, act, busy }: { s: SharedView; act: Act; busy: boolean }) {
  const slip = useSlip();
  const mine = s.legs.find((l) => l.me), open = s.status === "open";
  const picks = slip.items.filter((i) => Date.parse(i.kickoff) > Date.now());
  return (
    <article className="card overflow-hidden">
      <header className="flex items-center justify-between gap-3 border-b border-line p-4"><div className="min-w-0"><h3 className="display truncate pr-1 text-[24px]">{s.title}</h3><p className="mt-1 text-xs text-mute">{open ? `Zakłada ${s.owner.nick}, po ${fmtMoney(s.stake)} od osoby` : "Postawiony. Swoją część masz w Kuponach."}</p></div><div className="flex-none text-right"><div className="num text-2xl font-bold leading-none">{s.legs.length ? fmtOdds(s.total) : "–"}</div><div className="mt-1 text-[11px] text-mute">kurs</div></div></header>
      {s.legs.length ? <ul className="divide-y divide-line">{s.legs.map((l) => <li key={l.userId} className="flex items-center gap-3 px-4 py-3"><Avatar nick={l.nick} avatar={l.avatar} size={34} ring={l.me} /><div className="min-w-0 flex-1"><b className="block truncate text-sm">{l.sel.pick_label}</b><span className="block truncate text-xs text-mute">{l.sel.home} – {l.sel.away}, {l.sel.market_label.toLowerCase()}</span></div><span className="num text-lg font-semibold">{fmtOdds(l.sel.odds)}</span></li>)}</ul> : <p className="px-4 py-6 text-center text-sm text-mute">Jeszcze nikt nie dorzucił typu.</p>}
      {open ? (
        <footer className="space-y-3 border-t border-line bg-panel2/30 p-4">
          <div>
            <span className="label">{mine ? "Zmień swój typ na" : "Dorzuć swój typ"}</span>
            {picks.length ? <div className="grid gap-2 sm:grid-cols-2">{picks.map((i) => <button key={i.key} disabled={busy} onClick={async () => { if (await act({ action: "sharedJoin", slip: s.id, leg: { event_id: i.event_id, league: i.league, market_key: i.market_key, pick: i.pick, odds: i.odds } }, "Typ dodany do wspólnego kuponu")) slip.remove(i.key); }} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-panel px-3 py-2.5 text-left text-sm transition-colors hover:border-accent/50"><span className="min-w-0"><b className="block truncate">{i.pick_label}</b><span className="block truncate text-xs text-mute">{i.home} – {i.away}</span></span><span className="num font-bold">{fmtOdds(i.odds)}</span></button>)}</div>
              : <p className="text-sm text-mute">Kliknij kurs przy dowolnym meczu, żeby trafił na Twój kupon, i wróć tutaj. <Link href="/mecze" className="font-bold text-accent">Przejdź do meczów</Link></p>}
          </div>
          <div className="flex flex-wrap gap-2">
            {s.owner.me ? <button className="btn-primary flex-1" disabled={busy || s.legs.length < 2} onClick={() => act({ action: "sharedPlace", slip: s.id, seen: s.total }, "Wspólny kupon postawiony. Trzymajcie kciuki!", true)}>{s.legs.length < 2 ? "Potrzeba co najmniej 2 osób" : `Postaw za wszystkich (${s.legs.length} × ${fmtMoney(s.stake)})`}</button> : <p className="min-w-0 flex-1 self-center text-xs text-mute">Kupon postawi {s.owner.nick}. Dopiero wtedy z Twojego konta zejdzie {fmtMoney(s.stake)}.</p>}
            {s.owner.me || mine ? <button className="btn-ghost" disabled={busy} onClick={() => act({ action: "sharedLeave", slip: s.id }, s.owner.me ? "Kupon usunięty" : "Wycofano Twój typ")}>{s.owner.me ? "Usuń kupon" : "Wycofaj się"}</button> : null}
          </div>
        </footer>
      ) : null}
    </article>
  );
}
