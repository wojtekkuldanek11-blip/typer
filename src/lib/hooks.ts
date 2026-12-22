"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export type PollState<T> = {
  data: T | null;
  error: string | null;
  loading: boolean;
  /** czas ostatniej UDANEJ aktualizacji */
  updatedAt: string | null;
  reload: () => void;
};

/** Pobiera JSON i odświeża co `intervalMs` (wstrzymuje, gdy karta jest w tle). */
export function usePoll<T>(url: string | null, intervalMs: number): PollState<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seq = useRef(0);

  const load = useCallback(async () => {
    if (!url) return;
    const my = ++seq.current;
    try {
      const res = await fetch(url, { cache: "no-store" });
      const body = await res.json().catch(() => ({}));
      if (my !== seq.current) return;
      if (!res.ok) throw new Error(body?.error ?? `HTTP ${res.status}`);
      setData(body as T);
      setError(null);
      setUpdatedAt(new Date().toISOString());
    } catch (err) {
      if (my === seq.current) setError((err as Error).message);
    } finally {
      if (my === seq.current) setLoading(false);
    }
  }, [url]);

  // nowe dane od zera tylko przy zmianie adresu; sama zmiana częstotliwości nie czyści ekranu
  const shown = useRef<string | null>(null);
  useEffect(() => {
    if (shown.current !== url) {
      shown.current = url;
      setLoading(true);
      setData(null);
    }
    let alive = true;
    const tick = async () => {
      if (!alive) return;
      if (document.visibilityState === "visible") await load();
      if (alive && intervalMs > 0) timer.current = setTimeout(tick, intervalMs);
    };
    tick();
    const onVis = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      alive = false;
      if (timer.current) clearTimeout(timer.current);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [load, intervalMs, url]);

  return { data, error, loading, updatedAt, reload: load };
}

export async function postJson<T = unknown>(url: string, body: unknown): Promise<{ ok: boolean; status: number; data: T & { error?: string } }> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}
