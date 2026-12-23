"use client";
import { useState } from "react";
import { Crown, Medal } from "lucide-react";
import { Avatar, Place, Section, timeLeft } from "@/components/group-ui";
import { Empty, ErrorBox, Skeleton, TeamLogo } from "@/components/ui";
import { fmtDateTime, fmtMoney, fmtSigned, plural } from "@/lib/format";
import { LEAGUES, LEAGUE_BY_ID } from "@/lib/leagues";
import type { Named } from "@/lib/play-logic";
import type { PoolView, SeasonData } from "@/lib/play-types";
import { usePlay } from "./use-play";

const monthName = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString("pl-PL", { month: "long", year: "numeric" });

export function Season({ group }: { group: string }) {
  const { data: d, error } = usePlay<SeasonData>(group, "season");
  if (error && !d) return <ErrorBox>{error}</ErrorBox>;
  if (!d) return <Skeleton rows={4} />;
  const [y, m] = d.month.split("-").map(Number);
  const left = Math.ceil((new Date(y, m, 1).getTime() - Date.now()) / 86400_000);
  const max = Math.max(d.start, ...d.rows.map((r) => r.balance));
  return (
    <>
      <div className="card relative mt-5 overflow-hidden p-5 sm:p-6">
        <Crown size={150} className="pointer-events-none absolute -right-6 -top-8 rotate-12 text-warn/10" aria-hidden />
        <h2 className="display text-[28px] first-letter:uppercase sm:text-[36px]">{monthName(d.month)}</h2>
        <p className="mt-1.5 max-w-xl text-sm text-mute">Każdy zaczął od {fmtMoney(d.start)}. Zostało {left} {plural(left, "dzień", "dni", "dni")}. Liczą się wszystkie Twoje kupony z tego miesiąca.</p>
        <ol className="relative mt-5 space-y-3.5">
          {d.rows.map((r, i) => {
            const diff = r.balance - d.start;
            return (
              <li key={r.userId} className="grid grid-cols-[28px_38px_minmax(0,1fr)_auto] items-center gap-3">
                {r.counted && !r.reset ? <Place n={i + 1} /> : <span className="text-center text-mute">–</span>}
                <Avatar nick={r.nick} avatar={r.avatar} size={38} ring={r.me} />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-2"><span className={`truncate font-bold ${r.me ? "text-accent" : ""}`}>{r.nick}</span><span className="flex-none text-xs text-mute">{r.reset ? "wyzerował konto" : r.counted ? `${r.won} z ${r.won + r.lost}${r.pending ? `, ${r.pending} w grze` : ""}` : "jeszcze nie grał"}</span></div>
                  <div className="mt-1.5 h-2 overflow-hidden bg-panel2" style={{ transform: "skewX(-15deg)" }} aria-hidden><div className={`h-full transition-[width] duration-700 ${i === 0 && r.counted ? "bg-warn" : diff >= 0 ? "bg-accent" : "bg-loss/80"}`} style={{ width: `${Math.max(2, (r.balance / max) * 100)}%` }} /></div>
                  {r.skipped ? <div className="mt-1 text-[11px] text-mute">Nie {r.skipped === 1 ? "liczy" : "liczą"} się {r.skipped} {plural(r.skipped, "kupon", "kupony", "kuponów")} ze stawką wyższą niż saldo sezonu</div> : null}
                </div>
                <div className="text-right"><div className="num text-xl font-bold leading-none">{fmtMoney(r.balance)}</div><div className={`num mt-1 text-xs font-semibold ${diff > 0 ? "text-win" : diff < 0 ? "text-loss" : "text-mute"}`}>{fmtSigned(diff)}</div></div>
              </li>
            );
          })}
        </ol>
      </div>
      <p className="mt-2 text-xs text-mute">Saldo sezonu jest osobne od Twojego portfela. Kupon ze stawką wyższą niż saldo sezonu się nie liczy, żeby większy portfel nie dawał przewagi.</p>
      <Section title="Tablica mistrzów">
        {d.history.length ? (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {d.history.map((h) => {
              const win = h.rows.filter((r) => r.place === 1);
              return (
                <li key={h.month} className="card flex items-center gap-3.5 p-4">
                  <span className="grid h-12 w-12 flex-none place-items-center rounded-2xl bg-warn/15 text-warn"><Medal size={25} /></span>
                  <span className="min-w-0"><span className="block text-xs text-mute first-letter:uppercase">{monthName(h.month)}</span><span className="block truncate text-lg font-extrabold">{win.map((w) => w.nick).join(" i ")}</span><span className="num text-sm text-mute">{fmtMoney(win[0]?.balance)}</span></span>
                </li>
              );
            })}
          </ul>
        ) : <Empty>Pierwszego mistrza poznacie po zakończeniu miesiąca, gdy rozliczą się wszystkie kupony.</Empty>}
      </Section>
    </>
  );
}

/* ---------------- Typy na cały sezon ---------------- */

const DOMESTIC = LEAGUES.filter((l) => !l.cup && !l.id.startsWith("uefa.") && l.id !== "eng.2");

export function Pools({ group }: { group: string }) {
  const { data: d, error, act, busy } = usePlay<{ pools: PoolView[] }>(group, "pools", 300_000);
  const [league, setLeague] = useState("eng.1");
  const [days, setDays] = useState(14);
  if (error && !d) return <ErrorBox>{error}</ErrorBox>;
  if (!d) return <Skeleton rows={4} />;
  const free = DOMESTIC.filter((l) => !d.pools.some((p) => p.league === l.id));
  const sel = free.some((l) => l.id === league) ? league : free[0]?.id;
  return (
    <>
      <p className="mt-5 text-sm text-mute">Mistrz to 5 punktów, król strzelców 5, każdy trafiony spadkowicz 2. Sezon już trwa, więc macie czas do wybranego terminu. Potem typy się blokują i widać je u wszystkich.</p>
      <div className="mt-4 space-y-4">{d.pools.map((p) => <Pool key={p.id} p={p} act={act} busy={busy} />)}</div>
      {free.length ? (
        <Section title="Dodaj ligę">
          <form className="card card-pad flex flex-col gap-4 sm:flex-row sm:items-end" onSubmit={(e) => { e.preventDefault(); act({ action: "pool", league: sel, days }, "Typy otwarte. Grupa dostała powiadomienie."); }}>
            <label className="flex-1"><span className="label">Liga</span><select className="field h-12" value={sel} onChange={(e) => setLeague(e.target.value)}>{free.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
            <label className="flex-1"><span className="label">Czas na typowanie</span><select className="field h-12" value={days} onChange={(e) => setDays(Number(e.target.value))}>{[[3, "3 dni"], [7, "tydzień"], [14, "2 tygodnie"], [30, "miesiąc"]].map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
            <button className="btn-primary !min-h-[48px]" disabled={busy}>Otwórz typy</button>
          </form>
        </Section>
      ) : null}
    </>
  );
}

function Pool({ p, act, busy }: { p: PoolView; act: (b: object, ok?: string) => Promise<boolean>; busy: boolean }) {
  const [champ, setChamp] = useState(p.mine?.champion.id ?? "");
  const [down, setDown] = useState<string[]>(p.mine?.relegated.map((t) => t.id) ?? []);
  const [scorer, setScorer] = useState(p.mine?.scorer?.id ?? "");
  const [edit, setEdit] = useState(!p.mine);
  const need = p.options.relegated;
  const flip = (id: string) => setDown((l) => (l.includes(id) ? l.filter((x) => x !== id) : l.length < need ? [...l, id] : l));
  const Team = ({ t, hit }: { t: Named; hit?: boolean }) => <span className={`inline-flex items-center gap-1.5 ${hit ? "font-bold text-win" : ""}`}>{t.logo ? <TeamLogo src={t.logo} size={18} /> : null}{t.name}</span>;
  const s = p.state;
  return (
    <article className="card overflow-hidden">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-4">
        <h3 className="display text-[24px]">{LEAGUE_BY_ID[p.league]?.name} <span className="text-mute">{p.season}</span></h3>
        <span className={`text-sm font-bold ${p.closed ? "text-mute" : "text-accent"}`}>{s?.final ? "Sezon zakończony" : p.closed ? "Typy zablokowane" : `Zostało ${timeLeft(p.deadline)}`}</span>
      </header>
      {!p.closed ? (
        <div className="p-4">
          {edit && p.options.teams.length ? (
            <form onSubmit={async (e) => { e.preventDefault(); if (await act({ action: "poolTip", pool: p.id, champion: champ, relegated: down, scorer: scorer || null }, "Typy zapisane")) setEdit(false); }}>
              <div className="grid gap-4 sm:grid-cols-2">
                <label><span className="label">Mistrz</span><select required className="field h-12" value={champ} onChange={(e) => { setChamp(e.target.value); setDown((l) => l.filter((x) => x !== e.target.value)); }}><option value="">Wybierz drużynę</option>{p.options.teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
                <label><span className="label">Król strzelców</span><select className="field h-12" value={scorer} onChange={(e) => setScorer(e.target.value)}><option value="">Bez typu</option>{p.options.scorers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
              </div>
              <fieldset className="mt-4"><legend className="label">Spadkowicze ({down.length} z {need})</legend>
                <div className="flex flex-wrap gap-1.5">{p.options.teams.filter((t) => t.id !== champ).map((t) => <button type="button" key={t.id} aria-pressed={down.includes(t.id)} disabled={!down.includes(t.id) && down.length >= need} onClick={() => flip(t.id)} className={`chip disabled:opacity-40 ${down.includes(t.id) ? "!border-loss/50 !bg-loss/15 !text-loss" : ""}`}><TeamLogo src={t.logo} size={16} />{t.name}</button>)}</div>
              </fieldset>
              <button className="btn-primary mt-5 w-full sm:w-auto" disabled={busy || !champ || down.length !== need}>Zapisz typy</button>
            </form>
          ) : p.mine ? (
            <div className="flex flex-wrap items-start justify-between gap-4 text-sm">
              <dl className="grid gap-2"><div><dt className="inline text-mute">Mistrz: </dt><dd className="inline"><Team t={p.mine.champion} /></dd></div><div><dt className="inline text-mute">Spadek: </dt><dd className="inline">{p.mine.relegated.map((t) => t.name).join(", ")}</dd></div><div><dt className="inline text-mute">Król strzelców: </dt><dd className="inline">{p.mine.scorer?.name ?? "bez typu"}</dd></div></dl>
              <button className="btn-ghost" onClick={() => setEdit(true)}>Zmień</button>
            </div>
          ) : <p className="text-sm text-mute">ESPN nie podaje teraz listy drużyn. Spróbuj za chwilę.</p>}
          <p className="mt-4 text-xs text-mute">{p.given.length ? `Typy oddali: ${p.given.join(", ")}. Zobaczysz je po terminie, czyli ${fmtDateTime(p.deadline)}.` : "Nikt jeszcze nie typował."}</p>
        </div>
      ) : p.tips.length ? (
        <ol className="divide-y divide-line">
          {p.tips.map((t, i) => (
            <li key={t.userId} className="flex items-start gap-3 p-4">
              <Place n={i + 1} /><Avatar nick={t.nick} avatar={t.avatar} size={32} ring={t.me} />
              <div className="min-w-0 flex-1 text-sm"><b className={t.me ? "text-accent" : ""}>{t.nick}</b>
                <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-mute"><span>Mistrz: <Team t={t.tip.champion} hit={s?.champion.id === t.tip.champion.id} /></span><span>Spadek: {t.tip.relegated.map((x, k) => <span key={x.id}>{k ? ", " : ""}<span className={s?.relegated.some((y) => y.id === x.id) ? "font-bold text-win" : ""}>{x.name}</span></span>)}</span>{t.tip.scorer ? <span>Strzelec: <span className={s?.scorers.some((y) => y.id === t.tip.scorer!.id) ? "font-bold text-win" : ""}>{t.tip.scorer.name}</span></span> : null}</div>
              </div>
              <span className="num text-2xl font-bold leading-none">{t.points}<span className="ml-1 text-xs font-semibold text-mute">pkt</span></span>
            </li>
          ))}
        </ol>
      ) : <p className="p-4 text-sm text-mute">Nikt nie oddał typów przed terminem.</p>}
      {p.closed && s && !s.final ? <p className="border-t border-line px-4 py-3 text-xs text-mute">Punkty według dzisiejszej tabeli. Ostateczne będą po ostatniej kolejce.</p> : null}
    </article>
  );
}
