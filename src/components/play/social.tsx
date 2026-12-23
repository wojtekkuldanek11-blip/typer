"use client";
import { useEffect, useRef, useState } from "react";
import { MessageCircle, SendHorizontal, SmilePlus, Trash2 } from "lucide-react";
import { Avatar } from "@/components/group-ui";
import { ErrorBox, Skeleton } from "@/components/ui";
import { dayLabel, fmtTime } from "@/lib/format";
import { EMOJI, type ChatMsg, type Social } from "@/lib/play-types";
import { usePlay } from "./use-play";

type Act = (b: object, ok?: string) => Promise<boolean>;

function Composer({ onSend, placeholder }: { onSend: (t: string) => Promise<boolean>; placeholder: string }) {
  const [t, setT] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (!t.trim() || busy) return; setBusy(true); if (await onSend(t.trim())) setT(""); setBusy(false); }}>
      <input className="field h-12 min-w-0 flex-1 text-[16px]" maxLength={500} value={t} onChange={(e) => setT(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
      <button className="btn-primary !min-h-[48px] !px-4" disabled={busy || !t.trim()} aria-label="Wyślij"><SendHorizontal size={18} /></button>
    </form>
  );
}

export function Chat({ group, owner }: { group: string; owner: boolean }) {
  const { data: d, error, act } = usePlay<{ messages: ChatMsg[] }>(group, "chat", 8000);
  const box = useRef<HTMLDivElement>(null);
  const last = d?.messages[d.messages.length - 1]?.id;
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [last]);
  if (error && !d) return <ErrorBox>{error}</ErrorBox>;
  if (!d) return <Skeleton rows={5} />;
  let day = "";
  return (
    <section className="card mt-5 flex h-[min(68vh,640px)] flex-col overflow-hidden">
      <div ref={box} className="flex-1 space-y-1 overflow-y-auto p-4" aria-live="polite">
        {d.messages.length ? d.messages.map((m, i) => {
          const label = dayLabel(m.at), newDay = label !== day, prev = d.messages[i - 1];
          day = label;
          const first = newDay || prev?.userId !== m.userId;
          return (
            <div key={m.id}>
              {newDay ? <p className="py-3 text-center text-xs font-semibold text-mute">{label}</p> : null}
              <div className={`group flex items-end gap-2 ${m.me ? "flex-row-reverse" : ""} ${first ? "pt-2" : ""}`}>
                <span className="w-8 flex-none">{first && !m.me ? <Avatar nick={m.nick} avatar={m.avatar} size={32} /> : null}</span>
                <div className="max-w-[78%]">
                  {first && !m.me ? <span className="mb-0.5 block pl-1 text-xs font-bold text-mute">{m.nick}</span> : null}
                  <p className={`break-words rounded-2xl px-3.5 py-2 text-[15px] ${m.me ? "rounded-br-md bg-accent font-semibold text-accent-ink" : "rounded-bl-md bg-panel2"}`}>{m.body}<span className={`ml-2 text-[10px] ${m.me ? "text-accent-ink/60" : "text-mute"}`}>{fmtTime(m.at)}</span></p>
                </div>
                {m.me || owner ? <button className="p-1.5 text-mute opacity-50 transition-opacity hover:text-loss hover:opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100" aria-label="Usuń wiadomość" onClick={() => act({ action: "uncomment", comment: m.id })}><Trash2 size={14} /></button> : null}
              </div>
            </div>
          );
        }) : <p className="grid h-full place-items-center text-center text-sm text-mute">Cisza jak przed pierwszym gwizdkiem. Napisz coś!</p>}
      </div>
      <div className="border-t border-line p-3"><Composer placeholder="Napisz do grupy" onSend={(body) => act({ action: "comment", body, bet: null })} /></div>
    </section>
  );
}

/** Reakcje i komentarze pod kuponem. */
export function BetSocial({ bet, data, act, owner }: { bet: string; data: Social | null; act: Act; owner: boolean }) {
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState(false);
  const cs = data?.comments[bet] ?? [], rs = data?.reactions[bet] ?? [];
  return (
    <div className="mx-3 rounded-b-2xl border border-t-0 border-line bg-[#0e1317] px-3 py-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {rs.map((r) => <button key={r.emoji} title={r.nicks.join(", ")} aria-label={`${r.emoji}: ${r.nicks.join(", ")}`} aria-pressed={r.mine} onClick={() => act({ action: "react", bet, emoji: r.mine ? null : r.emoji })} className={`flex h-9 animate-pop items-center gap-1.5 rounded-full px-2.5 text-sm font-bold ${r.mine ? "bg-accent/20 text-accent ring-1 ring-accent/50" : "bg-panel2"}`}><span className="text-base">{r.emoji}</span>{r.count}</button>)}
        {pick ? <span className="flex animate-rise gap-0.5 rounded-full bg-panel2 p-0.5">{EMOJI.map((e) => <button key={e} aria-label={`Reakcja ${e}`} className="grid h-9 w-9 place-items-center rounded-full text-lg transition-transform hover:scale-125 active:scale-90" onClick={() => { setPick(false); act({ action: "react", bet, emoji: e }); }}>{e}</button>)}</span>
          : <button className="grid h-9 w-9 place-items-center rounded-full text-mute hover:bg-panel2 hover:text-ink" aria-label="Dodaj reakcję" onClick={() => setPick(true)}><SmilePlus size={18} /></button>}
        <button className="ml-auto flex h-9 items-center gap-1.5 rounded-full px-2.5 text-xs font-bold text-mute hover:text-ink" aria-expanded={open} onClick={() => setOpen(!open)}><MessageCircle size={16} />{cs.length ? `Komentarze (${cs.length})` : "Skomentuj"}</button>
      </div>
      {open ? (
        <div className="mt-2 space-y-2 border-t border-line pb-1 pt-3">
          {cs.map((c) => <div key={c.id} className="flex items-start gap-2 text-sm"><Avatar nick={c.nick} avatar={c.avatar} size={24} /><p className="min-w-0 flex-1 break-words"><b className={c.me ? "text-accent" : ""}>{c.nick}</b> {c.body}</p>{c.me || owner ? <button className="p-1 text-mute hover:text-loss" aria-label="Usuń komentarz" onClick={() => act({ action: "uncomment", comment: c.id })}><Trash2 size={13} /></button> : null}</div>)}
          <Composer placeholder="Napisz komentarz" onSend={(body) => act({ action: "comment", body, bet })} />
        </div>
      ) : null}
    </div>
  );
}
