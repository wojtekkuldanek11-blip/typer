"use client";
import { useMemo, useState } from "react";
import type { MatchDetail, MatchEvent, PitchEvent, PitchKind } from "@/lib/types";
import { Empty, TeamLogo, teamColor } from "./ui";
import { GameLine, resOf, ResultBadge } from "./football";

const KIND: Record<PitchKind, string> = { goal: "Gol", on: "Strzał obroniony", off: "Strzał niecelny", blocked: "Strzał zablokowany", foul: "Faul", corner: "Rzut rożny", offside: "Spalony", yellow: "Żółta kartka", red: "Czerwona kartka" };
const FILTERS: { id: string; label: string; kinds: PitchKind[] }[] = [
  { id: "shots", label: "Strzały i gole", kinds: ["goal", "on", "off", "blocked"] },
  { id: "goals", label: "Gole", kinds: ["goal"] },
  { id: "cards", label: "Kartki", kinds: ["yellow", "red"] },
  { id: "fouls", label: "Faule i spalone", kinds: ["foul", "offside", "yellow", "red"] },
  { id: "corners", label: "Rożne", kinds: ["corner"] },
];
const min = (s: string) => { const m = s.match(/^(\d+)/); return m ? Number(m[1]) : 0; };

/** Dwa kluby o podobnym kolorze zlewałyby się na boisku – wtedy goście są biali. */
function sideColors(e: MatchEvent) {
  const h = teamColor(e.home.color, "#76e11f"), a = teamColor(e.away.color, "#edf1f5");
  const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const [x, y] = [rgb(h), rgb(a)];
  const green = (c: number[]) => c[1] > 110 && c[1] > c[0] * 1.3 && c[1] > c[2] * 1.2; // zielony ginie na murawie
  const home = green(x) ? "#a9ff58" : h;
  return { home, away: Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) < 110 || green(y) ? "#ffffff" : a };
}

function PitchView({ e, list }: { e: MatchEvent; list: PitchEvent[] }) {
  const [filter, setFilter] = useState("shots");
  const [sel, setSel] = useState<string | null>(null);
  const col = sideColors(e);
  const f = FILTERS.find((x) => x.id === filter)!;
  const shown = list.filter((p) => f.kinds.includes(p.kind));
  const cur = shown.find((p) => p.id === sel) ?? shown[shown.length - 1] ?? null;
  const W = 1050, H = 680, X = (v: number) => (v / 100) * W, Y = (v: number) => (v / 100) * H;
  const count = (side: "home" | "away") => shown.filter((p) => p.side === side).length;

  return (
    <section className="card overflow-hidden">
      <div className="no-bar flex gap-2 overflow-x-auto p-3">
        {FILTERS.map((x) => <button key={x.id} className={`chip ${filter === x.id ? "chip-on" : ""}`} onClick={() => { setFilter(x.id); setSel(null); }}>{x.label}</button>)}
      </div>
      <div className="relative px-3">
        <svg viewBox={`-14 -14 ${W + 28} ${H + 28}`} className="block w-full rounded-xl" role="group" aria-label={`Boisko: ${f.label}`}>
          <defs>
            <linearGradient id="turf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#14392a" /><stop offset="1" stopColor="#0f2c21" /></linearGradient>
            <marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10z" fill="#fff" fillOpacity=".8" /></marker>
          </defs>
          <rect x="-14" y="-14" width={W + 28} height={H + 28} fill="url(#turf)" />
          {Array.from({ length: 6 }, (_, i) => <rect key={i} x={i * 175} y="0" width="87.5" height={H} fill="#fff" fillOpacity=".022" />)}
          <g fill="none" stroke="#fff" strokeOpacity=".3" strokeWidth="2.5">
            <rect width={W} height={H} /><path d={`M${W / 2} 0V${H}`} /><circle cx={W / 2} cy={H / 2} r="91" />
            <rect y={H / 2 - 201} width="165" height="402" /><rect y={H / 2 - 91} width="55" height="182" />
            <rect x={W - 165} y={H / 2 - 201} width="165" height="402" /><rect x={W - 55} y={H / 2 - 91} width="55" height="182" />
            <path d={`M165 ${H / 2 - 73}A91 91 0 0 1 165 ${H / 2 + 73}M${W - 165} ${H / 2 - 73}A91 91 0 0 0 ${W - 165} ${H / 2 + 73}`} />
          </g>
          <g fill="#fff" fillOpacity=".55"><rect x="-10" y={H / 2 - 37} width="10" height="74" /><rect x={W} y={H / 2 - 37} width="10" height="74" /></g>
          {cur && cur.x2 !== null && ["goal", "on", "off", "blocked"].includes(cur.kind) ? <line x1={X(cur.x)} y1={Y(cur.y)} x2={X(cur.x2)} y2={Y(cur.y2!)} stroke="#fff" strokeOpacity=".75" strokeWidth="4" strokeDasharray="10 8" markerEnd="url(#arr)" /> : null}
          {shown.map((p) => {
            const on = p.id === cur?.id, c = col[p.side], x = X(p.x), y = Y(p.y);
            return (
              <g key={p.id} onClick={() => setSel(p.id)} onMouseEnter={() => setSel(p.id)} className="cursor-pointer" role="button" tabIndex={0} aria-label={`${p.minute} ${KIND[p.kind]} ${p.player ?? ""}`} onKeyDown={(ev) => (ev.key === "Enter" || ev.key === " ") && (ev.preventDefault(), setSel(p.id))}>
                <circle cx={x} cy={y} r="30" fill="transparent" />
                {on ? <circle cx={x} cy={y} r="27" fill="none" stroke="#fff" strokeWidth="3.5" /> : null}
                {p.kind === "goal" ? <><circle cx={x} cy={y} r="18" fill={c} stroke="#fff" strokeWidth="4" /><circle cx={x} cy={y} r="6" fill="#0b0e11" /></> :
                  p.kind === "yellow" || p.kind === "red" ? <rect x={x - 9} y={y - 13} width="18" height="26" rx="3" fill={p.kind === "red" ? "#ff4d5a" : "#f5b83d"} stroke={c} strokeWidth="4" /> :
                  p.kind === "on" ? <circle cx={x} cy={y} r="13" fill={c} stroke="#0b0e11" strokeWidth="2.5" /> :
                  <circle cx={x} cy={y} r="11" fill={c} fillOpacity=".18" stroke={c} strokeWidth="4" />}
              </g>
            );
          })}
        </svg>
      </div>
      <div className="flex items-center justify-between px-4 pt-3 text-sm font-bold">
        <span className="flex min-w-0 items-center gap-2"><span className="h-3 w-3 flex-none rounded-full ring-1 ring-white/20" style={{ background: col.home }} /><span className="truncate">{e.home.short}</span><span className="num text-lg">{count("home")}</span></span>
        <span className="flex min-w-0 items-center gap-2"><span className="num text-lg">{count("away")}</span><span className="truncate">{e.away.short}</span><span className="h-3 w-3 flex-none rounded-full ring-1 ring-white/20" style={{ background: col.away }} /></span>
      </div>
      <p className="min-h-[46px] px-4 pb-4 pt-2 text-sm text-mute" aria-live="polite">
        {cur ? <><b className="num text-base text-ink">{cur.minute}</b> <span className="text-ink">{KIND[cur.kind]}</span>{cur.player ? `, ${cur.player}` : ""} ({cur.side === "home" ? e.home.short : e.away.short})</> : "Jeszcze nic takiego się nie wydarzyło."}
      </p>
    </section>
  );
}

const AXIS = new Set(["goal", "own-goal", "yellow-card", "red-card", "substitution"]);
const axisKind = (t: string) => (t.startsWith("goal") || t.includes("penalty---scored") ? "goal" : t.includes("red") ? "red-card" : t.includes("yellow") ? "yellow-card" : t);

/** Oś meczu 0–90 minut: gole, kartki i zmiany; gospodarze nad linią, goście pod. */
function Axis({ e, d }: { e: MatchEvent; d: MatchDetail }) {
  const items = d.commentary.map((c) => ({ ...c, k: axisKind(c.type) })).filter((c) => AXIS.has(c.k) && c.side);
  const now = e.state === "in" ? Math.min(90, min(e.clock)) : 90;
  const stack = new Map<string, number>();
  if (!items.length) return null;
  return (
    <section className="card card-pad">
      <h3 className="section-title mb-3">Oś meczu</h3>
      <div className="grid grid-cols-[22px_minmax(0,1fr)] gap-3">
        <div className="flex flex-col justify-between py-3"><TeamLogo src={e.home.logo} size={22} /><TeamLogo src={e.away.logo} size={22} /></div>
        <div className="relative h-[124px]">
          <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-panel2"><div className="h-full rounded-full bg-accent/70" style={{ width: `${(now / 90) * 100}%` }} /></div>
          <span className="absolute left-1/2 top-1/2 h-4 w-0.5 -translate-y-1/2 bg-mute/60" aria-hidden />
          {items.map((c) => {
            const m = Math.min(90, min(c.minute)), slot = `${c.side}-${Math.round(m / 3.5)}`, n = stack.get(slot) ?? 0;
            stack.set(slot, n + 1);
            const off = 12 + n * 19;
            if (n > 2) return null;
            return (
              <span key={c.id} title={`${c.minute} ${c.label}: ${c.player ?? ""}`} className="absolute grid h-[18px] w-[18px] -translate-x-1/2 place-items-center"
                style={{ left: `${(m / 90) * 100}%`, ...(c.side === "home" ? { bottom: `calc(50% + ${off - 4}px)` } : { top: `calc(50% + ${off - 4}px)` }) }}>
                {c.k === "goal" || c.k === "own-goal" ? <span className="grid h-[18px] w-[18px] place-items-center rounded-full bg-ink"><span className="h-1.5 w-1.5 rounded-full bg-ground" /></span> :
                  c.k === "substitution" ? <span className="text-[13px] font-black leading-none text-mute">⇄</span> :
                  <span className={`h-[14px] w-[10px] rounded-[2px] ${c.k === "red-card" ? "bg-live" : "bg-warn"}`} />}
              </span>
            );
          })}
        </div>
      </div>
      <div className="num mt-1 flex justify-between pl-[34px] text-[12px] text-mute"><span>0&apos;</span><span>45&apos;</span><span>90&apos;</span></div>
    </section>
  );
}

const BIG = (t: string) => axisKind(t) === "goal" || t === "own-goal";

export function LiveView({ e, d }: { e: MatchEvent; d: MatchDetail | null }) {
  const [all, setAll] = useState(false);
  const items = d?.commentary ?? [];
  const key = useMemo(() => items.filter((c) => AXIS.has(axisKind(c.type)) || !c.side || c.type.startsWith("penalty") || c.type.startsWith("var")), [items]);
  if (!d || (!items.length && !d.pitch.length)) return <Empty>{e.state === "pre" ? "Boisko i relacja pojawią się po pierwszym gwizdku." : "ESPN nie podaje relacji z tego meczu."}</Empty>;
  const list = all ? items : key;
  return (
    <div className="space-y-4">
      {d.pitch.length ? <PitchView e={e} list={d.pitch} /> : null}
      <Axis e={e} d={d} />
      <section className="card overflow-hidden">
        <header className="flex items-center justify-between gap-2 px-4 py-3">
          <h3 className="section-title">Relacja</h3>
          <div className="flex gap-1.5"><button className={`chip ${!all ? "chip-on" : ""}`} onClick={() => setAll(false)}>Najważniejsze</button><button className={`chip ${all ? "chip-on" : ""}`} onClick={() => setAll(true)}>Wszystko</button></div>
        </header>
        <ol>
          {list.map((c) => {
            const t = c.side === "home" ? e.home : c.side === "away" ? e.away : null;
            const k = axisKind(c.type);
            return (
              <li key={c.id} className={`grid grid-cols-[52px_22px_minmax(0,1fr)] items-center gap-3 border-t border-line/60 px-4 py-2.5 ${BIG(c.type) ? "bg-accent/[0.09]" : ""}`}>
                <span className="num text-[15px] font-semibold text-mute">{c.minute}</span>
                {t ? <TeamLogo src={t.logo} size={20} /> : <span />}
                <span className="min-w-0 text-sm">
                  <span className={`${BIG(c.type) ? "text-base font-extrabold text-accent" : "font-bold"}`}>{c.label}</span>
                  {k === "yellow-card" || k === "red-card" ? <span className={`ml-2 inline-block h-3 w-2 rounded-[2px] align-[-1px] ${k === "red-card" ? "bg-live" : "bg-warn"}`} aria-hidden /> : null}
                  {c.player ? <span className="block truncate text-[13px] text-mute">{k === "substitution" && c.second ? <>wchodzi <span className="text-ink">{c.player}</span>, schodzi {c.second}</> : BIG(c.type) && c.second ? <>{c.player}, asysta: {c.second}</> : c.player}</span> : null}
                </span>
              </li>
            );
          })}
        </ol>
        {!list.length ? <p className="px-4 pb-5 text-sm text-mute">Jeszcze nic ważnego się nie wydarzyło.</p> : null}
      </section>
      <p className="text-[11px] text-mute">Pozycje i relacja: ESPN. Goli samobójczych nie ma na boisku, bo ich położenie w danych jest niejednoznaczne; są w relacji.</p>
    </div>
  );
}

export function H2H({ e, d }: { e: MatchEvent; d: MatchDetail | null }) {
  const h = d?.h2h ?? [], last = d?.lastGames ?? [];
  if (!h.length && !last.some((l) => l.games.length)) return <Empty>ESPN nie podaje historii spotkań tych drużyn.</Empty>;
  const w = { Z: 0, R: 0, P: 0 };
  for (const g of h) w[resOf(g, e.home.id)]++;
  return (
    <div className="space-y-5">
      {h.length ? (
        <section className="card overflow-hidden">
          <div className="p-4">
            <h3 className="section-title">Bezpośrednie mecze</h3>
            <div className="mt-3 flex h-10 gap-1 overflow-hidden rounded-lg text-sm font-extrabold">
              {([["Z", "bg-win text-accent-ink"], ["R", "bg-[#3a434e]"], ["P", "bg-[#dfe5ec] text-ground"]] as const).map(([k, c]) => w[k] ? <span key={k} className={`grid min-w-[36px] place-items-center ${c}`} style={{ flexGrow: w[k] }}>{w[k]}</span> : null)}
            </div>
            <div className="mt-2 flex justify-between text-xs text-mute"><span>Wygrane {e.home.short}</span><span>Remisy</span><span>Wygrane {e.away.short}</span></div>
          </div>
          <div className="divide-y divide-line border-t border-line">{h.map((g) => <GameLine key={g.id} g={g} />)}</div>
        </section>
      ) : null}
      <div className="grid gap-5 md:grid-cols-2">
        {[e.home, e.away].map((t) => {
          const games = last.find((l) => l.teamId === t.id)?.games ?? [];
          return games.length ? (
            <section key={t.id} className="card overflow-hidden">
              <header className="flex items-center gap-2.5 px-4 py-3"><TeamLogo src={t.logo} size={22} /><h3 className="min-w-0 flex-1 truncate text-sm font-extrabold">{t.short}</h3><span className="flex gap-1">{[...games].reverse().map((g) => <ResultBadge key={g.id} r={resOf(g, t.id)} />)}</span></header>
              <div className="divide-y divide-line border-t border-line">{games.map((g) => <GameLine key={g.id} g={g} teamId={t.id} />)}</div>
            </section>
          ) : null;
        })}
      </div>
    </div>
  );
}
