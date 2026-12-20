"use client";
import type { ReactNode } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { ago, STATUS_PL } from "@/lib/format";

export function TeamLogo({ src, size = 20 }: { src: string | null | undefined; size?: number }) {
  if (!src || !src.startsWith("https://")) {
    return <span className="inline-block flex-none rounded-full bg-panel2" style={{ width: size, height: size }} />;
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" width={size} height={size} loading="lazy" className="flex-none object-contain" style={{ width: size, height: size }} />;
}

export function PageHeader({ title, sub, right }: { title: string; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">{title}</h1>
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
    status === "void" ? "bg-warn/15 text-warn" :
    status === "cancelled" ? "bg-mute/15 text-mute" :
    "bg-panel2 text-ink";
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ${cls}`}>{STATUS_PL[status] ?? status}</span>;
}

export function LiveDot() {
  return <span className="mr-1.5 inline-block h-2 w-2 animate-pulseDot rounded-full bg-live align-middle" />;
}

/** Informacja o świeżości danych – nie udajemy aktualizacji na żywo. */
export function Freshness({ updatedAt, error, loading, onReload }: { updatedAt: string | null; error: string | null; loading: boolean; onReload: () => void }) {
  return (
    <div className="flex items-center gap-2 text-xs text-mute">
      {error ? <AlertTriangle size={14} className="text-warn" /> : null}
      <span>
        {error ? "Błąd odświeżania · ostatnie dane: " : "Zaktualizowano "}
        <span className="text-ink">{ago(updatedAt)}</span>
      </span>
      <button onClick={onReload} className="rounded-md p-1.5 hover:bg-panel2 hover:text-ink" aria-label="Odśwież">
        <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
      </button>
    </div>
  );
}

export function ErrorBox({ children }: { children: ReactNode }) {
  return <div className="mb-4 flex gap-3 rounded-xl border border-warn/30 bg-warn/10 p-4 text-sm text-warn"><AlertTriangle size={18} className="mt-0.5 flex-none" /><div>{children}</div></div>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="card px-6 py-12 text-center text-sm text-mute">{children}</div>;
}

export function Skeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-14 animate-pulse rounded-xl bg-panel" />
      ))}
    </div>
  );
}

export function Kpi({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "pos" | "neg" | null }) {
  return (
    <div className="card card-pad animate-fadeIn">
      <div className="text-xs font-medium text-mute">{label}</div>
      <div className={`num mt-1.5 text-2xl font-semibold ${tone === "pos" ? "text-win" : tone === "neg" ? "text-loss" : ""}`}>{value}</div>
      {hint ? <div className="mt-1 text-xs text-mute">{hint}</div> : null}
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { id: T; label: ReactNode }[] }) {
  return (
    <div className="flex gap-1 overflow-x-auto rounded-lg border border-line bg-panel p-1">
      {items.map((it) => (
        <button
          key={it.id}
          onClick={() => onChange(it.id)}
          className={`min-h-[36px] whitespace-nowrap rounded-md px-3.5 text-sm font-medium transition-colors ${value === it.id ? "bg-panel2 text-ink shadow" : "text-mute hover:text-ink"}`}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}
