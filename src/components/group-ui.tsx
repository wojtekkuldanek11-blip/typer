"use client";
import { createContext, useContext, type ReactNode } from "react";

/** nick → awatar, żeby nie przekazywać go przez każdy komponent grupy */
export const AvatarCtx = createContext<Map<string, string | null>>(new Map());

/** Kółko z inicjałami – kolor stały dla danego nicku. */
export function Avatar({ nick, size = 36, ring, avatar }: { nick: string; size?: number; ring?: boolean; avatar?: string | null }) {
  const ctx = useContext(AvatarCtx);
  const [emoji, hue] = (avatar ?? ctx.get(nick) ?? "").split("|");
  let h = 0;
  for (const ch of nick) h = (h * 31 + ch.charCodeAt(0)) % 360;
  const initials = nick.replace(/[^\p{L}\p{N} ]/gu, " ").trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "?";
  return (
    <span
      className={`inline-grid shrink-0 place-items-center rounded-full font-extrabold text-white ${ring ? "ring-2 ring-accent ring-offset-2 ring-offset-panel" : ""}`}
      style={{ width: size, height: size, fontSize: size * (emoji ? 0.54 : 0.38), background: `linear-gradient(145deg, hsl(${hue || h} 58% 46%), hsl(${hue || h} 60% 26%))` }}
      aria-hidden
    >
      {emoji || initials}
    </span>
  );
}

export function Form({ form }: { form: ("W" | "L")[] }) {
  if (!form.length) return <span className="text-xs text-mute">–</span>;
  return (
    <span className="flex gap-1" aria-label={`Ostatnie wyniki: ${form.map((f) => (f === "W" ? "wygrany" : "przegrany")).join(", ")}`}>
      {form.map((f, i) => (
        <span key={i} className={`grid h-[18px] w-[18px] place-items-center rounded text-[10px] font-extrabold ${f === "W" ? "bg-win/20 text-win" : "bg-loss/20 text-loss"}`}>
          {f === "W" ? "W" : "P"}
        </span>
      ))}
    </span>
  );
}

export function Place({ n }: { n: number }) {
  const cls = n === 1 ? "bg-warn text-ground" : n === 2 ? "bg-[#c3ccd6] text-ground" : n === 3 ? "bg-[#c98a54] text-ground" : "bg-panel2 text-mute";
  return <span className={`num grid h-7 w-7 shrink-0 place-items-center rounded-lg text-[15px] font-bold ${cls}`}>{n}</span>;
}

export function timeLeft(iso: string) {
  const ms = Date.parse(iso) - Date.now();
  if (ms <= 0) return "koniec";
  const m = Math.floor(ms / 60000);
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  if (d > 0) return `${d} d ${h} h`;
  if (h > 0) return `${h} h ${m % 60} min`;
  return `${m} min`;
}

export function Section({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <section className="mt-6">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="section-title">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}
