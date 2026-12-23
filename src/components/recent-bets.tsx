"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";
import { useApp } from "./providers";
import { BetCard, useCashQuotes } from "./bet-card";
import { Empty, Skeleton } from "./ui";
import { useBets } from "@/lib/useData";
import { usePoll } from "@/lib/hooks";
import type { MatchEvent } from "@/lib/types";

/** Czy jest prawa kolumna z kuponem (szeroki ekran). null = jeszcze nie wiadomo. */
export function useWide(): boolean | null {
  const [wide, setWide] = useState<boolean | null>(null);
  useEffect(() => {
    const m = window.matchMedia("(min-width: 1280px)");
    const on = () => setWide(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return wide;
}

/** Ostatnie kupony: na komputerze pod kuponem po prawej, na telefonie na dole Startu. */
export function RecentBets({ count = 5 }: { count?: number }) {
  const { settings } = useApp();
  const { bets } = useBets(count);
  const cash = useCashQuotes(bets);
  const playing = (bets ?? []).some((b) => b.status === "pending" && b.bet_selections.some((s) => Date.parse(s.kickoff) <= Date.now()));
  const live = usePoll<{ events: MatchEvent[] }>(playing ? "/api/events?view=live" : null, settings.refreshSeconds * 1000);
  const liveMap = useMemo(() => new Map((live.data?.events ?? []).map((e) => [e.id, e])), [live.data]);
  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="section-title">Ostatnie kupony</h2>
        <Link href="/kupony" className="group flex items-center gap-1 text-sm font-semibold text-accent">Wszystkie <ArrowRight size={14} className="transition-transform duration-200 group-hover:translate-x-1" /></Link>
      </div>
      {!bets ? <Skeleton rows={3} /> : bets.length ? (
        <div className="space-y-3">{bets.map((b) => <BetCard key={b.id} bet={b} live={liveMap} cash={cash.quotes.get(b.id)} onChanged={cash.reload} />)}</div>
      ) : <Empty>Nie masz jeszcze kuponów. Wybierz kurs przy meczu, aby zacząć.</Empty>}
    </section>
  );
}
