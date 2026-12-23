"use client";
import { useState } from "react";
import { Flame, Lightbulb, Snowflake, TrendingDown, TrendingUp } from "lucide-react";
import { insights } from "@/lib/play-logic";
import type { BetRow } from "@/lib/db-types";
import type { profitCalendar, SplitRow, Streaks } from "@/lib/analytics";
import { fmtSigned, plural } from "@/lib/format";

const coupons = (n: number) => plural(n, "kupon", "kupony", "kuponów");
const tips = (n: number) => plural(n, "typ", "typy", "typów");

export function StreakCard({ s }: { s: Streaks }) {
  const hot = s.kind === "won";
  const Icon = hot ? Flame : Snowflake;
  return (
    <div className="card relative flex items-center gap-4 overflow-hidden p-5">
      {s.current >= 3 ? <span className={`pointer-events-none absolute -left-10 top-1/2 h-40 w-40 -translate-y-1/2 rounded-full blur-3xl ${hot ? "bg-warn/20" : "bg-[#5aa9ff]/15"}`} aria-hidden /> : null}
      <span className={`relative grid h-16 w-16 flex-none place-items-center rounded-2xl ${!s.kind ? "bg-panel2 text-mute" : hot ? "bg-warn/15 text-warn" : "bg-[#5aa9ff]/15 text-[#7dbbff]"}`}><Icon size={32} /></span>
      <div className="relative min-w-0">
        <div className="text-xs font-semibold text-mute">Aktualna passa</div>
        {s.kind ? <div className="mt-0.5 text-xl font-extrabold leading-tight"><span className="num text-[34px] leading-none">{s.current}</span> {hot ? (s.current === 1 ? "wygrany" : s.current < 5 ? "wygrane" : "wygranych") : s.current === 1 ? "przegrany" : s.current < 5 ? "przegrane" : "przegranych"} {s.current > 1 ? "z rzędu" : "kupon"}</div> : <div className="mt-1 text-sm">Zacznie się od pierwszego rozliczonego kuponu.</div>}
        <div className="mt-1 text-xs text-mute">Rekord wygranych: {s.bestWon}. Najdłuższa zła passa: {s.worstLost}.</div>
      </div>
    </div>
  );
}

/** Kalendarz: im mocniejszy kolor, tym większy zysk (zielony) albo strata (czerwony) danego dnia. */
export function ProfitCalendar({ weeks }: { weeks: ReturnType<typeof profitCalendar> }) {
  const [sel, setSel] = useState<string | null>(null);
  const days = weeks.flat();
  const max = Math.max(1, ...days.map((d) => Math.abs(d.profit ?? 0)));
  const plus = days.filter((d) => (d.profit ?? 0) > 0).length, minus = days.filter((d) => (d.profit ?? 0) < 0).length;
  const cur = days.find((d) => d.day === sel);
  const color = (p: number | null) => (p === null ? "#1c2229" : p === 0 ? "#3a434e" : `rgba(${p > 0 ? "118,225,31" : "255,92,98"},${(0.3 + 0.7 * Math.sqrt(Math.abs(p) / max)).toFixed(2)})`);
  const month = (i: number) => {
    const d = new Date(`${weeks[i][0].day}T12:00:00`), prev = i ? new Date(`${weeks[i - 1][0].day}T12:00:00`) : null;
    return !prev || prev.getMonth() !== d.getMonth() ? d.toLocaleDateString("pl-PL", { month: "short" }) : "";
  };
  return (
    <section className="card card-pad mt-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="section-title">Kalendarz zysków</h2>
        <span className="text-xs text-mute">pół roku: <b className="text-win">{plus} dni na plusie</b>, <b className="text-loss">{minus} na minusie</b></span>
      </div>
      <div className="no-bar mt-4 overflow-x-auto" dir="rtl">
        <div className="inline-grid min-w-full gap-[3px]" dir="ltr" style={{ gridTemplateColumns: `22px repeat(${weeks.length}, minmax(13px, 1fr))` }}>
          <span />{weeks.map((_, i) => <span key={i} className="h-4 whitespace-nowrap text-[10px] text-mute">{i === 0 && month(1) ? "" : month(i)}</span>)}
          {["Pn", "", "Śr", "", "Pt", "", "Nd"].map((n, r) => [
            <span key={`l${r}`} className="self-center text-[10px] text-mute">{n}</span>,
            ...weeks.map((w) => {
              const d = w[r];
              return d.future ? <span key={d.day} /> : (
                <button key={d.day} onClick={() => setSel(d.day)} onMouseEnter={() => setSel(d.day)} aria-label={`${d.day}: ${d.profit === null ? "brak" : fmtSigned(d.profit)}`}
                  className={`aspect-square w-full max-w-[24px] rounded-[4px] transition-transform hover:scale-125 ${sel === d.day ? "ring-2 ring-ink" : ""}`} style={{ background: color(d.profit) }} />
              );
            }),
          ])}
        </div>
      </div>
      <p className="mt-3 min-h-[20px] text-sm text-mute" aria-live="polite">
        {cur ? <>{new Date(`${cur.day}T12:00:00`).toLocaleDateString("pl-PL", { weekday: "long", day: "numeric", month: "long" })}: {cur.profit === null ? "nic się nie rozliczyło" : <><b className={cur.profit > 0 ? "text-win" : cur.profit < 0 ? "text-loss" : "text-ink"}>{fmtSigned(cur.profit)}</b> ({cur.count} {coupons(cur.count)})</>}</> : "Wybierz dzień, żeby zobaczyć wynik."}
      </p>
    </section>
  );
}

export function SplitTable({ title, rows, label }: { title: string; rows: SplitRow[]; label: "typy" | "kupony" }) {
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.profit)));
  return (
    <section className="card overflow-hidden">
      <header className="flex items-center justify-between px-4 py-3 sm:px-5"><h2 className="section-title">{title}</h2><span className="hidden gap-4 text-right text-[11px] font-semibold text-mute sm:flex"><span className="w-16">Trafione</span><span className="w-[72px]">Zwrot</span><span className="w-[100px]">Zysk</span></span></header>
      {rows.length ? (
        <ul>
          {rows.map((r) => {
            const dec = r.won + r.lost, roi = r.staked ? r.profit / r.staked : 0;
            return (
              <li key={r.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 border-t border-line/70 px-4 py-3 transition-colors hover:bg-white/[0.02] sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1.4fr)_64px_72px_100px] sm:px-5">
                <span className="min-w-0"><span className="block truncate text-sm font-bold">{r.key}</span><span className="text-[11px] text-mute">{r.count} {label === "typy" ? tips(r.count) : coupons(r.count)}<span className="sm:hidden">{dec ? `, ${Math.round((r.won / dec) * 100)}% trafionych` : ""}</span></span></span>
                {/* pasek od środka: strata w lewo, zysk w prawo */}
                <span className="relative order-last col-span-2 h-2 rounded-full bg-panel2 sm:order-none sm:col-span-1" aria-hidden>
                  <span className={`absolute inset-y-0 rounded-full ${r.profit >= 0 ? "left-1/2 bg-win" : "right-1/2 bg-loss"}`} style={{ width: `${(Math.abs(r.profit) / max) * 50}%` }} />
                  <span className="absolute inset-y-[-3px] left-1/2 w-px bg-mute/60" />
                </span>
                <span className="num hidden text-right text-base sm:block" title="Trafione">{dec ? `${Math.round((r.won / dec) * 100)}%` : "–"}</span>
                <span className={`num hidden text-right text-base sm:block ${roi > 0 ? "text-win" : roi < 0 ? "text-loss" : "text-mute"}`} title="Zwrot z postawionych pieniędzy">{roi > 0 ? "+" : ""}{(roi * 100).toFixed(0).replace("-", "−")}%</span>
                <span className={`num text-right text-lg font-semibold ${r.profit > 0 ? "text-win" : r.profit < 0 ? "text-loss" : "text-mute"}`}>{fmtSigned(r.profit)}</span>
              </li>
            );
          })}
        </ul>
      ) : <p className="border-t border-line px-4 py-8 text-center text-sm text-mute">Brak rozliczonych kuponów w tym okresie.</p>}
    </section>
  );
}

/** Mocne i słabe strony zdaniami. */
export function Insights({ bets }: { bets: BetRow[] }) {
  const list = insights(bets, fmtSigned);
  return (
    <section className="card card-pad mt-4">
      <h2 className="section-title mb-3">Twoje mocne strony</h2>
      {list.length ? (
        <ul className="grid gap-2 md:grid-cols-2">
          {list.map((x) => {
            const Icon = x.tone === "good" ? TrendingUp : x.tone === "bad" ? TrendingDown : Lightbulb;
            return <li key={x.text} className={`flex gap-3 rounded-xl p-3.5 text-[15px] font-semibold leading-snug ${x.tone === "good" ? "bg-win/[0.08]" : x.tone === "bad" ? "bg-loss/[0.08]" : "bg-panel2/60"}`}><Icon size={19} className={`mt-0.5 flex-none ${x.tone === "good" ? "text-win" : x.tone === "bad" ? "text-loss" : "text-warn"}`} />{x.text}</li>;
          })}
        </ul>
      ) : <p className="text-sm text-mute">Pojawią się po co najmniej 5 rozliczonych typach jednego rodzaju. Z mniejszej liczby nic by nie wynikało.</p>}
    </section>
  );
}
