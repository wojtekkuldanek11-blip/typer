"use client";
import { useState } from "react";
import type { BetRow } from "@/lib/db-types";
import { summarize } from "@/lib/analytics";
import { badges, nearMisses, profitCurve } from "@/lib/play-logic";
import { fmtMoney, fmtOdds, fmtSigned } from "@/lib/format";
import { BalanceChart } from "./charts";
import { Avatar, Form } from "./group-ui";
import { BetCard } from "./bet-card";
import { Empty, Stat } from "./ui";

/** Wizytówka gracza: awatar, liczby, wykres zysku, najlepszy kupon i odznaki. */
export function ProfileView({ nick, avatar, balance, bets, action }: { nick: string; avatar: string | null; balance: number | null; bets: BetRow[]; action?: React.ReactNode }) {
  const s = summarize(bets), won = bets.filter((b) => b.status === "won");
  const best = won.length ? won.reduce((a, b) => (b.payout - b.stake > a.payout - a.stake ? b : a)) : null;
  const top = won.reduce((m, b) => Math.max(m, b.total_odds), 0), list = badges(bets), got = list.filter((b) => b.got).length;
  const hue = Number(avatar?.split("|")[1] ?? 95);
  const form = bets.filter((b) => b.status === "won" || b.status === "lost").sort((a, b) => (b.settled_at ?? "").localeCompare(a.settled_at ?? "")).slice(0, 5).map((b) => (b.status === "won" ? "W" as const : "L" as const));
  return (
    <>
      <header className="relative overflow-hidden rounded-2xl border border-line bg-[#0c1013]">
        <div className="pointer-events-none absolute inset-0" style={{ background: `linear-gradient(105deg, hsl(${hue} 60% 30% / .75), transparent 62%)` }} aria-hidden />
        <div className="pointer-events-none absolute -right-10 inset-y-0 w-1/2 -skew-x-[15deg] bg-white/[0.02]" aria-hidden />
        <div className="relative flex flex-wrap items-center gap-5 p-5 sm:p-7">
          <Avatar nick={nick} avatar={avatar} size={92} />
          <div className="min-w-0 flex-1"><h1 className="display truncate pr-2 text-[36px] sm:text-[50px]">{nick}</h1><div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm"><span>Saldo <b className="num text-xl text-accent">{balance === null ? "–" : fmtMoney(balance)}</b></span><Form form={form} /></div></div>
          {action}
        </div>
        <div className="relative grid grid-cols-2 gap-5 border-t border-white/[0.07] bg-black/20 p-5 sm:grid-cols-4 sm:px-7">
          <Stat label="Zysk" value={fmtSigned(s.profit)} tone={s.profit > 0 ? "pos" : s.profit < 0 ? "neg" : null} hint={`${s.total} postawionych`} />
          <Stat label="Trafione" value={s.won + s.lost ? `${Math.round(s.winRate * 100)}%` : "–"} hint={`${s.won} z ${s.won + s.lost}`} />
          <Stat label="Najwyższy trafiony kurs" value={top ? fmtOdds(top) : "–"} />
          <Stat label="Zabrakło jednego" value={nearMisses(bets).length} hint="kuponów AKO" />
        </div>
      </header>
      <div className="mt-4 grid items-start gap-4 xl:grid-cols-2">
        <section className="card card-pad"><h2 className="section-title mb-3">Zysk w czasie</h2><BalanceChart data={profitCurve(bets)} height={220} label="Zysk" /></section>
        <section><h2 className="section-title mb-3">Najlepszy kupon</h2>{best ? <BetCard bet={best} readOnly /> : <Empty>Czeka na pierwszą wygraną.</Empty>}</section>
      </div>
      <section className="mt-6">
        <h2 className="section-title mb-3">Odznaki ({got} z {list.length})</h2>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {list.map((b) => (
            <li key={b.id} className={`card relative overflow-hidden p-4 ${b.got ? "!border-warn/35" : ""}`}>
              {b.got ? <span className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full bg-warn/20 blur-2xl" aria-hidden /> : null}
              <span className={`relative block text-[34px] leading-none ${b.got ? "" : "opacity-35 grayscale"}`} aria-hidden>{b.icon}</span>
              <b className={`relative mt-2.5 block text-sm ${b.got ? "" : "text-mute"}`}>{b.name}</b>
              <span className="relative mt-0.5 block text-xs leading-snug text-mute">{b.how}</span>
              {b.got ? <span className="relative mt-2 block text-xs font-bold text-warn">Zdobyta</span> : <span className="mt-3 block h-1.5 overflow-hidden rounded-full bg-panel2" aria-label={`Postęp ${Math.round(b.progress * 100)}%`}><span className="block h-full rounded-full bg-mute" style={{ width: `${b.progress * 100}%` }} /></span>}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

const FACES = ["⚽", "🦁", "🦅", "🐺", "🦊", "🐻", "🐯", "🦈", "🐉", "🦍", "🐸", "🦉", "🔥", "⚡", "👑", "🎯", "🚀", "🍀", "🤖", "👽", "💀", "🥷", "🧙", "😎"];
const HUES = [95, 150, 190, 215, 260, 300, 340, 5, 30, 48];

export function AvatarPicker({ nick, avatar, onSave, busy }: { nick: string; avatar: string | null; onSave: (nick: string, avatar: string | null) => void; busy: boolean }) {
  const [n, setN] = useState(nick);
  const [face, setFace] = useState(avatar?.split("|")[0] ?? "");
  const [hue, setHue] = useState(Number(avatar?.split("|")[1] ?? 95));
  const value = face ? `${face}|${hue}` : null;
  return (
    <form className="card card-pad mb-4 animate-rise" onSubmit={(e) => { e.preventDefault(); onSave(n.trim(), value); }}>
      <div className="flex flex-col gap-5 sm:flex-row">
        <div className="flex flex-none flex-col items-center gap-3"><Avatar nick={n || "?"} avatar={value ?? "|"} size={104} />{face ? <button type="button" className="text-xs font-semibold text-mute hover:text-ink" onClick={() => setFace("")}>Same inicjały</button> : null}</div>
        <div className="min-w-0 flex-1 space-y-4">
          <div><label className="label" htmlFor="pf-nick">Nick</label><input id="pf-nick" className="field h-12 text-[16px] font-bold" minLength={2} maxLength={24} required value={n} onChange={(e) => setN(e.target.value)} /></div>
          <fieldset><legend className="label">Postać</legend><div className="flex flex-wrap gap-1.5">{FACES.map((f) => <button type="button" key={f} aria-pressed={face === f} aria-label={`Postać ${f}`} onClick={() => setFace(f)} className={`grid h-11 w-11 place-items-center rounded-xl text-2xl transition-transform hover:scale-110 active:scale-95 ${face === f ? "bg-accent/25 ring-2 ring-accent" : "bg-panel2"}`}>{f}</button>)}</div></fieldset>
          {face ? <fieldset><legend className="label">Kolor</legend><div className="flex flex-wrap gap-2">{HUES.map((h) => <button type="button" key={h} aria-pressed={hue === h} aria-label={`Kolor ${h}`} onClick={() => setHue(h)} className={`h-9 w-9 rounded-full ${hue === h ? "ring-2 ring-ink ring-offset-2 ring-offset-panel" : ""}`} style={{ background: `linear-gradient(145deg, hsl(${h} 58% 46%), hsl(${h} 60% 26%))` }} />)}</div></fieldset> : null}
          <button className="btn-primary" disabled={busy || n.trim().length < 2}>Zapisz profil</button>
        </div>
      </div>
    </form>
  );
}
