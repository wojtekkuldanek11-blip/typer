"use client";
import { useCallback, useState } from "react";
import { useApp } from "@/components/providers";
import { postJson, usePoll } from "@/lib/hooks";
import type { PlayPart } from "@/lib/play-types";

/** Dane jednej części grupy i wysyłanie akcji. */
export function usePlay<T>(group: string, part: PlayPart, every = 60_000) {
  const { toast, refresh, bump } = useApp();
  const p = usePoll<T>(`/api/groups/${group}/play?part=${part}`, every);
  const [busy, setBusy] = useState(false);
  const { reload } = p;
  const act = useCallback(async (body: object, ok?: string, money = false) => {
    setBusy(true);
    const r = await postJson(`/api/groups/${group}/play`, body);
    setBusy(false);
    if (r.ok) { if (ok) toast(ok, "ok"); } else toast(r.data.error ?? "Nie udało się. Spróbuj jeszcze raz.", "err");
    reload();
    if (r.ok && money) { await refresh(); bump(); }
    return r.ok;
  }, [group, reload, toast, refresh, bump]);
  return { ...p, act, busy };
}
