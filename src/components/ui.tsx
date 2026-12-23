"use client";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { ago, STATUS_PL } from "@/lib/format";
import { LEAGUE_BY_ID, flagUrl } from "@/lib/leagues";

/* eslint-disable @next/next/no-img-element */

export function TeamLogo({ src, size = 20, className = "" }: { src: string | null | undefined; size?: number; className?: string }) {
  if (!src || !src.startsWith("https://")) {
    return <span className={`inline-block flex-none rounded-full bg-panel2 ${className}`} style={{ width: size, height: size }} />;
  }
  return <img src={src} alt="" width={size} height={size} loading="lazy" className={`flex-none object-contain ${className}`} style={{ width: size, height: size }} />;
}

export function Flag({ code, size = 16 }: { code: string | undefined; size?: number }) {
  if (!code) return null;
  return (
    <img src={flagUrl(code)} alt="" loading="lazy" className="flex-none rounded-[3px] object-cover ring-1 ring-white/10"
      style={{ width: Math.round(size * 1.4), height: size }} />
  );
}

/** Flaga kraju + logo ligi + nazwa – nagłówek grupy meczów, jak we Flashscore. */
export function LeagueMark({ name, logo, size = 18 }: { name: string; logo?: string | null; size?: number }) {
  if (logo) return <TeamLogo src={logo} size={size} />;
  const initials = name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-md bg-panel2 font-extrabold text-ink ring-1 ring-line"
      style={{ width: size, height: size, fontSize: Math.max(8, size * 0.42) }}
      aria-hidden
    >
      {initials}
    </span>
  );
}

export function LeagueBadge({ league, logo, size = "md", round }: { league: string; logo?: string | null; size?: "sm" | "md"; round?: string | null }) {
  const l = LEAGUE_BY_ID[league];
  const s = size === "sm" ? 14 : 16;
  return (
    <span className="flex min-w-0 items-center gap-2">
      <Flag code={l?.flag} size={s - 2} />
      {logo ? <TeamLogo src={logo} size={s + 4} /> : null}
      <span className="min-w-0 truncate">
        <span className={`font-bold text-ink ${size === "sm" ? "text-xs" : "text-sm"}`}>{l?.name ?? league}</span>
        {round ? <span className="ml-1.5 text-xs font-medium text-mute">{round}</span> : size === "md" && l ? <span className="ml-1.5 text-xs font-medium text-mute">{l.country}</span> : null}
      </span>
    </span>
  );
}

export function PageHeader({ title, sub, right }: { title: string; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="display text-[34px] sm:text-[44px]">{title}</h1>
        {sub ? <p className="mt-1 text-sm text-mute">{sub}</p> : null}
      </div>
      {right}
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const cls =
    status === "won" ? "bg-win/15 text-win" :
    status === "lost" ? "bg-loss/15 text-loss" :
    status === "void" || status === "cashed" ? "bg-warn/15 text-warn" :
    status === "cancelled" ? "bg-mute/15 text-mute" :
    "bg-panel2 text-ink";
  return <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-bold ${cls}`}>{STATUS_PL[status] ?? status}</span>;
}

export function LiveDot() {
  return (
    <span className="relative mr-1.5 inline-flex h-1.5 w-1.5 align-middle" aria-hidden>
      <span className="absolute inset-0 animate-ping rounded-full bg-live" />
      <span className="relative h-1.5 w-1.5 rounded-full bg-live" />
    </span>
  );
}

/** Liczba, która płynnie „dojeżdża” do nowej wartości (saldo, zysk). */
export function AnimatedNumber({ value, format, duration = 700 }: { value: number; format: (v: number) => string; duration?: number }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    if (start === value || typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      from.current = value;
      setShown(value);
      return;
    }
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / duration);
      const e = 1 - Math.pow(1 - k, 3);
      const v = start + (value - start) * e;
      from.current = v;
      setShown(v);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return <>{format(shown)}</>;
}

export function LivePill({ children }: { children: ReactNode }) {
  return (
    <span className="num inline-flex items-center rounded-md bg-live/15 px-1.5 py-0.5 text-[13px] font-bold leading-none text-live">
      <LiveDot />{children}
    </span>
  );
}

/** Informacja o świeżości danych – nie udajemy aktualizacji na żywo. */
export function Freshness({ updatedAt, error, loading, onReload }: { updatedAt: string | null; error: string | null; loading: boolean; onReload: () => void }) {
  return (
    <div className="flex items-center gap-1.5 text-xs text-mute">
      {error ? <AlertTriangle size={14} className="text-warn" /> : <span className="h-1.5 w-1.5 rounded-full bg-win" />}
      <span>
        {error ? "Błąd odświeżania · dane z " : "Aktualne · "}
        <span className="text-ink">{ago(updatedAt)}</span>
      </span>
      <button onClick={onReload} className="rounded-md p-1.5 hover:bg-panel2 hover:text-ink" aria-label="Odśwież">
        <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
      </button>
    </div>
  );
}

export function ErrorBox({ children }: { children: ReactNode }) {
  return <div className="mb-4 flex gap-3 rounded-xl border border-warn/30 bg-warn/[0.07] p-4 text-sm text-warn"><AlertTriangle size={18} className="mt-0.5 flex-none" /><div>{children}</div></div>;
}

export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="animate-rise rounded-xl border border-dashed border-line bg-panel/40 px-6 py-10 text-center text-sm text-mute">
      <svg viewBox="0 0 120 64" className="mx-auto mb-4 h-16 w-28" fill="none" aria-hidden>
        <rect x="6" y="10" width="108" height="48" rx="6" stroke="#252c35" strokeWidth="2" />
        <path d="M60 10v48" stroke="#252c35" strokeWidth="2" />
        <circle cx="60" cy="34" r="10" stroke="#252c35" strokeWidth="2" />
        <rect x="6" y="24" width="12" height="20" stroke="#252c35" strokeWidth="2" />
        <rect x="102" y="24" width="12" height="20" stroke="#252c35" strokeWidth="2" />
        <g className="origin-center animate-[drift_6s_ease-in-out_infinite]">
          <circle cx="82" cy="30" r="7" fill="#1c2229" stroke="#76e11f" strokeWidth="1.6" />
          <path d="M82 26.2l2.8 2-1 3.2h-3.6l-1-3.2z" fill="#76e11f" />
        </g>
      </svg>
      {children}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function Skeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: rows }, (_, i) => <div key={i} className="skeleton h-14" />)}
    </div>
  );
}

/** Liczba z etykietą. Bez ramki – wiele takich obok siebie tworzy pasek statystyk. */
export function Stat({ label, value, hint, tone, big }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "pos" | "neg" | null; big?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="text-xs font-semibold text-mute">{label}</div>
      <div className={`num mt-0.5 font-semibold leading-none ${big ? "text-4xl sm:text-5xl" : "text-2xl"} ${tone === "pos" ? "text-win" : tone === "neg" ? "text-loss" : ""}`}>{value}</div>
      {hint ? <div className="mt-1 text-xs text-mute">{hint}</div> : null}
    </div>
  );
}

/** Zachowane dla zgodności – kafelek z liczbą. */
export function Kpi(props: { label: string; value: ReactNode; hint?: ReactNode; tone?: "pos" | "neg" | null }) {
  return <div className="card card-pad card-hover"><Stat {...props} /></div>;
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { id: T; label: ReactNode }[] }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [bar, setBar] = useState<{ left: number; width: number } | null>(null);
  useLayoutEffect(() => {
    const el = wrap.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]');
    if (el && wrap.current) {
      setBar({ left: el.offsetLeft, width: el.offsetWidth });
      // wybrana zakładka zawsze widoczna, także na wąskim ekranie
      wrap.current.scrollTo({ left: el.offsetLeft - (wrap.current.clientWidth - el.offsetWidth) / 2, behavior: "smooth" });
    }
    const onResize = () => { const b = wrap.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]'); if (b) setBar({ left: b.offsetLeft, width: b.offsetWidth }); };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [value, items.length]);
  return (
    <div ref={wrap} className="no-bar relative flex gap-1 overflow-x-auto border-b border-line" role="tablist">
      {items.map((it) => (
        <button
          key={it.id}
          role="tab"
          aria-selected={value === it.id}
          onClick={() => onChange(it.id)}
          className={`relative min-h-[42px] whitespace-nowrap rounded-t-md px-3 text-sm font-bold transition-colors ${value === it.id ? "text-ink" : "text-mute hover:bg-panel/60 hover:text-ink"}`}
        >
          {it.label}
        </button>
      ))}
      {bar ? (
        <span
          className="pointer-events-none absolute bottom-0 h-[3px] -skew-x-[30deg] bg-accent shadow-[0_0_14px_#76e11f] transition-[left,width] duration-300 ease-[cubic-bezier(.2,.8,.2,1)]"
          style={{ left: bar.left, width: bar.width }}
          aria-hidden
        />
      ) : null}
    </div>
  );
}

/** Kolor klubowy, ale zawsze widoczny na ciemnym tle. */
export function teamColor(hex: string | null | undefined, fallback = "#8b96a3"): string {
  if (!hex || !/^[0-9a-f]{6}$/i.test(hex)) return fallback;
  const r = parseInt(hex.slice(0, 2), 16), g = parseInt(hex.slice(2, 4), 16), b = parseInt(hex.slice(4, 6), 16);
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return lum < 0.12 ? fallback : `#${hex}`;
}
