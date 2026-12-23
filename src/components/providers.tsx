"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { DEFAULT_SETTINGS, sanitizeSettings, type UserSettings } from "@/lib/settings";
import { postJson, usePoll } from "@/lib/hooks";
import { playSound, unlockSound } from "@/lib/sound";
import { systemOdds } from "@/lib/play-logic";
import type { MatchEvent } from "@/lib/types";
import { fmtMoney } from "@/lib/format";
import { clash } from "@/lib/slots";
import { Confetti } from "./confetti";

/* ------------------------- Aplikacja: saldo, ustawienia, toasty ------------------------- */

type Toast = { id: number; text: string; kind: "ok" | "err" | "info" };

type AppCtx = {
  email: string | null;
  userId: string | null;
  balance: number | null;
  settings: UserSettings;
  dataVersion: number;
  refresh: () => Promise<void>;
  bump: () => void;
  saveSettings: (s: UserSettings, msg?: string) => Promise<boolean>;
  toast: (text: string, kind?: Toast["kind"]) => void;
};

const Ctx = createContext<AppCtx | null>(null);
export const useApp = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("useApp poza AppProvider");
  return c;
};

export function AppProvider({ children }: { children: ReactNode }) {
  const sb = supabaseBrowser();
  const [email, setEmail] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [dataVersion, setVersion] = useState(0);
  const [party, setParty] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const tid = useRef(0);
  const soundsOn = useRef(true);
  soundsOn.current = settings.sounds;
  useEffect(() => {
    window.addEventListener("pointerdown", unlockSound);
    return () => window.removeEventListener("pointerdown", unlockSound);
  }, []);

  const toast = useCallback((text: string, kind: Toast["kind"] = "info") => {
    const id = ++tid.current;
    setToasts((t) => [...t, { id, text, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);

  const refresh = useCallback(async () => {
    const { data: u } = await sb.auth.getUser();
    if (!u.user) return;
    setEmail(u.user.email ?? null);
    setUserId(u.user.id);
    const { data } = await sb.from("profiles").select("balance, settings").eq("id", u.user.id).maybeSingle();
    if (data) {
      setBalance(Number(data.balance));
      setSettings(sanitizeSettings(data.settings));
    }
  }, [sb]);

  const bump = useCallback(() => setVersion((v) => v + 1), []);

  const saveSettings = useCallback(async (s: UserSettings, msg = "Zapisano ustawienia") => {
    if (!userId) return false;
    const { error } = await sb.from("profiles").update({ settings: s }).eq("id", userId);
    if (error) {
      toast(`Nie zapisano ustawień: ${error.message}`, "err");
      return false;
    }
    setSettings(s);
    toast(msg, "ok");
    return true;
  }, [sb, userId, toast]);

  // Automatyczne rozliczanie, gdy aplikacja jest otwarta
  useEffect(() => {
    refresh();
    let alive = true;
    const run = async () => {
      if (!alive || document.visibilityState !== "visible") return;
      const res = await postJson<{ graded?: number; bets?: Record<string, number>; errors?: string[] }>("/api/settle", {});
      if (!res.ok || !res.data?.bets) return;
      const b = res.data.bets;
      const total = Object.values(b).reduce((a, x) => a + x, 0);
      if (total || res.data.graded) {
        await refresh();
        bump();
        if (b.won) {
          toast(`Wygrane kupony: ${b.won}`, "ok");
          setParty((x) => x + 1);
          if (soundsOn.current) playSound("win");
        }
        if (b.lost) toast(`Przegrane kupony: ${b.lost}`, "err");
        if (b.void) toast(`Zwroty: ${b.void}`, "info");
      }
    };
    const first = setTimeout(run, 1500);
    const iv = setInterval(run, 45_000);
    return () => {
      alive = false;
      clearTimeout(first);
      clearInterval(iv);
    };
  }, [refresh, bump, toast]);

  const value = useMemo(
    () => ({ email, userId, balance, settings, dataVersion, refresh, bump, saveSettings, toast }),
    [email, userId, balance, settings, dataVersion, refresh, bump, saveSettings, toast],
  );

  return (
    <Ctx.Provider value={value}>
      <SlipProvider>{children}</SlipProvider>
      <GoalWatch />
      <Confetti run={party} />
      <div className="pointer-events-none fixed bottom-20 left-1/2 z-[60] flex -translate-x-1/2 flex-col items-center gap-2 lg:bottom-6" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`flex animate-toastIn items-center gap-2.5 rounded-xl px-4 py-3 text-sm font-semibold shadow-[0_18px_40px_-12px_rgba(0,0,0,.8)] ring-1 ring-black/10 ${
              t.kind === "ok" ? "bg-accent text-accent-ink" : t.kind === "err" ? "bg-loss text-white" : "bg-ink text-ground"
            }`}
          >
            <span className="grid h-5 w-5 flex-none animate-pop place-items-center rounded-full bg-black/15 text-[12px] font-black" aria-hidden>{t.kind === "ok" ? "✓" : t.kind === "err" ? "!" : "i"}</span>
            {t.text}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

/** Sygnał i komunikat przy golu w meczu z kuponu albo ulubionej drużyny. Porównuje kolejne prawdziwe odczyty wyniku. */
function GoalWatch() {
  const { settings, toast, dataVersion, userId } = useApp();
  const [mine, setMine] = useState<Set<string>>(new Set());
  const seen = useRef(new Map<string, number>());
  const favs = settings.favorites.length;
  useEffect(() => {
    if (!userId) return;
    supabaseBrowser().from("bet_selections").select("event_id, kickoff").eq("status", "pending").gte("kickoff", new Date(Date.now() - 4 * 3600_000).toISOString()).limit(200)
      .then(({ data }: { data: { event_id: string }[] | null }) => setMine(new Set((data ?? []).map((r) => r.event_id))));
  }, [userId, dataVersion]);
  const { data } = usePoll<{ events: MatchEvent[] }>(settings.sounds && (mine.size || favs) ? "/api/events?view=live" : null, 30_000);
  useEffect(() => {
    const fav = new Set(settings.favorites.map((t) => t.id));
    for (const e of data?.events ?? []) {
      if (!mine.has(e.id) && !fav.has(e.home.id) && !fav.has(e.away.id)) continue;
      const now = (e.home.score ?? 0) + (e.away.score ?? 0), before = seen.current.get(e.id);
      seen.current.set(e.id, now);
      if (before === undefined || now <= before) continue;
      playSound("goal");
      toast(`⚽ Gol! ${e.home.short} ${e.home.score}:${e.away.score} ${e.away.short}`, "ok");
    }
  }, [data, mine, settings.favorites, toast]);
  return null;
}

/* ------------------------- Kupon (bet slip) ------------------------- */

export type SlipItem = {
  key: string;
  event_id: string;
  league: string;
  league_name: string;
  home: string;
  away: string;
  kickoff: string;
  market_key: string;
  market_label: string;
  pick: string;
  pick_label: string;
  odds: number;
  source: string;
  changed?: "up" | "down" | "gone";
};

type SlipCtx = {
  items: SlipItem[];
  stake: string;
  setStake: (s: string) => void;
  toggle: (it: SlipItem) => void;
  remove: (key: string) => void;
  clear: () => void;
  has: (key: string) => boolean;
  open: boolean;
  setOpen: (v: boolean) => void;
  placing: boolean;
  place: () => Promise<void>;
  pendingChanges: boolean;
  /** wycena kreatora zakładów z serwera (dla typów z jednego meczu) */
  quote: Quote | null;
  quoting: boolean;
  total: number;
  /** kupon systemowy: ile typów musi wejść (null = zwykły kupon) */
  system: number | null;
  setSystem: (k: number | null) => void;
  canSystem: boolean;
  note: string;
  setNote: (s: string) => void;
  /** wczytuje zapisany kupon; zwraca, ile typów odpadło, bo mecz już się zaczął */
  load: (items: SlipItem[], stake?: string | null) => number;
};

export type Quote = { total: number; plain: number; groups: { event_id: string; factor: number; note: string | null }[]; error?: string; key: string };

const SCtx = createContext<SlipCtx | null>(null);
export const useSlip = () => {
  const c = useContext(SCtx);
  if (!c) throw new Error("useSlip poza SlipProvider");
  return c;
};

const SLIP_KEY = "mojtyper.slip.v1";

function SlipProvider({ children }: { children: ReactNode }) {
  const { toast, refresh, bump, balance } = useApp();
  const [items, setItems] = useState<SlipItem[]>([]);
  const [stake, setStake] = useState("10");
  const [open, setOpen] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [pendingChanges, setPendingChanges] = useState(false);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [quoteNonce, setQuoteNonce] = useState(0);
  const [sys, setSystem] = useState<number | null>(null);
  const [note, setNote] = useState("");

  useEffect(() => {
    try {
      const raw = localStorage.getItem(SLIP_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as { items: SlipItem[]; stake: string };
        setItems((saved.items ?? []).filter((i) => Date.parse(i.kickoff) > Date.now()));
        if (saved.stake) setStake(saved.stake);
      }
    } catch {
      /* pusty kupon */
    }
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(SLIP_KEY, JSON.stringify({ items, stake }));
    } catch {
      /* brak pamięci przeglądarki */
    }
  }, [items, stake]);

  // Typy z jednego meczu → kurs kreatora liczy serwer (korelacja), jak u bukmachera
  const slipKey = items.map((i) => `${i.key}@${i.odds}`).join(",");
  const needsQuote = new Set(items.map((i) => i.event_id)).size < items.length;
  useEffect(() => {
    if (!needsQuote) {
      setQuote(null);
      return;
    }
    let alive = true;
    setQuoting(true);
    const t = setTimeout(async () => {
      const res = await postJson<{ total: number; plain: number; groups: Quote["groups"] }>("/api/quote", {
        selections: items.map((i) => ({ event_id: i.event_id, league: i.league, market_key: i.market_key, pick: i.pick, odds: i.odds })),
      });
      if (!alive) return;
      setQuoting(false);
      if (res.ok) setQuote({ total: res.data.total, plain: res.data.plain, groups: res.data.groups, key: slipKey });
      else setQuote({ total: 0, plain: 0, groups: [], error: res.data.error ?? "Nie udało się wycenić", key: slipKey });
    }, 450);
    return () => {
      alive = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slipKey, needsQuote, quoteNonce]);

  const product = items.reduce((a, i) => a * i.odds, 1);
  const canSystem = !needsQuote && items.length >= 3 && items.length <= 10;
  const system = canSystem && sys && sys < items.length ? sys : null;
  const total = system ? Math.round(systemOdds(items.map((i) => i.odds), system) * 100) / 100 : needsQuote ? (quote && quote.key === slipKey && !quote.error ? quote.total : 0) : Math.round(product * 100) / 100;

  const toggle = useCallback((it: SlipItem) => {
    setPendingChanges(false);
    setItems((list) => {
      if (list.some((x) => x.key === it.key)) return list.filter((x) => x.key !== it.key);
      const started = Date.parse(it.kickoff) <= Date.now();
      const conflicts = list.filter((x) => clash(x, it) || (started && x.event_id === it.event_id));
      if (conflicts.length) {
        const rest = list.filter((x) => !conflicts.includes(x));
        toast(started ? "Zamieniono typ – na żywo można mieć jeden typ z meczu" : conflicts.some((x) => x.market_key === it.market_key)
          ? "Zamieniono typ – na ten rynek można mieć jeden typ"
          : "Zamieniono typ – tych typów nie można łączyć (jeden przesądza albo wyklucza drugi)", "info");
        return [...rest, it];
      }
      return [...list, it];
    });
  }, [toast]);

  const remove = useCallback((key: string) => setItems((l) => l.filter((x) => x.key !== key)), []);
  const clear = useCallback(() => {
    setItems([]);
    setSystem(null);
    setNote("");
    setPendingChanges(false);
  }, []);
  const load = useCallback((list: SlipItem[], st?: string | null) => {
    const ok = list.filter((i) => Date.parse(i.kickoff) > Date.now()).map((i) => ({ ...i, changed: undefined }));
    setItems(ok);
    setSystem(null);
    setPendingChanges(false);
    if (st) setStake(st);
    return list.length - ok.length;
  }, []);
  const has = useCallback((key: string) => items.some((x) => x.key === key), [items]);

  const place = useCallback(async () => {
    const amount = Number(String(stake).replace(",", "."));
    if (!items.length) return;
    if (!(amount > 0)) return toast("Wpisz stawkę", "err");
    if (balance !== null && amount > balance) return toast("Za mało wirtualnych monet", "err");
    if (items.some((i) => i.changed === "gone")) return toast("Usuń z kuponu typy, które nie są już dostępne", "err");
    if (needsQuote && (!total || quoting)) return toast(quote?.error ?? "Chwila – liczę kurs kreatora", "err");
    setPlacing(true);
    const res = await postJson<{ betId?: string; changed?: { event_id: string; market_key: string; pick: string; odds: number | null }[] }>("/api/bets", {
      stake: amount,
      acceptChanges: pendingChanges,
      quotedTotal: total,
      ...(system ? { system } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
      selections: items.map((i) => ({ event_id: i.event_id, league: i.league, market_key: i.market_key, pick: i.pick, odds: i.odds })),
    });
    setPlacing(false);
    if (res.ok) {
      toast(`Kupon postawiony: ${fmtMoney(amount)} monet`, "ok");
      clear();
      setOpen(false);
      await refresh();
      bump();
      return;
    }
    if (res.status === 409 && res.data.changed?.length) {
      const ch = res.data.changed;
      setItems((list) =>
        list.map((i) => {
          const c = ch.find((x) => x.event_id === i.event_id && x.market_key === i.market_key && x.pick === i.pick);
          if (!c) return { ...i, changed: undefined };
          if (c.odds === null) return { ...i, changed: "gone" };
          return { ...i, changed: c.odds > i.odds ? "up" : "down", odds: c.odds };
        }),
      );
      setPendingChanges(true);
    } else if (res.status === 409) {
      setQuoteNonce((n) => n + 1); // przelicz kurs kreatora
    }
    toast(res.data.error ?? "Nie udało się postawić kuponu", "err");
  }, [items, stake, balance, pendingChanges, toast, refresh, bump, needsQuote, total, quoting, quote, system, note, clear]);

  const value = useMemo(
    () => ({ items, stake, setStake, toggle, remove, clear, has, open, setOpen, placing, place, pendingChanges, quote, quoting, total, system, setSystem, canSystem, note, setNote, load }),
    [items, stake, toggle, remove, clear, has, open, placing, place, pendingChanges, quote, quoting, total, system, canSystem, note, load],
  );
  return <SCtx.Provider value={value}>{children}</SCtx.Provider>;
}
