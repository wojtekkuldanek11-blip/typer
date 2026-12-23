"use client";
import { useMemo, useState } from "react";
import { useBets } from "@/lib/useData";
import { usePoll } from "@/lib/hooks";
import { BetCard, useCashQuotes } from "@/components/bet-card";
import { Empty, PageHeader, Skeleton, Tabs } from "@/components/ui";
import { fmtMoney } from "@/lib/format";
import { nearMisses, type NearMiss } from "@/lib/play-logic";
import type { MatchEvent } from "@/lib/types";

type Res = { events: MatchEvent[] };

export default function BetsPage() {
  const { bets } = useBets();
  const cash = useCashQuotes(bets);
  const [tab, setTab] = useState<"pending" | "settled" | "near" | "all">("pending");
  const live = usePoll<Res>("/api/events?view=live", 30_000);
  const liveMap = useMemo(() => new Map((live.data?.events ?? []).map((e) => [e.id, e])), [live.data]);
  const pending = (bets ?? []).filter((b) => b.status === "pending");
  const list = (bets ?? []).filter((b) => (tab === "all" ? true : tab === "pending" ? b.status === "pending" : b.status !== "pending"));
  const near = useMemo(() => nearMisses(bets ?? []), [bets]);
  const inPlay = pending.reduce((a, b) => a + b.stake, 0);
  const potential = pending.reduce((a, b) => a + b.potential_return, 0);

  return (
    <>
      <PageHeader
        title="Kupony"
        sub={pending.length ? `${pending.length} w grze · stawki ${fmtMoney(inPlay)} · możliwy zwrot ${fmtMoney(potential)}` : "Twoje postawione kupony."}
        right={<Tabs value={tab} onChange={setTab} items={[{ id: "pending", label: `Oczekujące (${pending.length})` }, { id: "settled", label: "Rozliczone" }, { id: "near", label: "Zabrakło jednego" }, { id: "all", label: "Wszystkie" }]} />}
      />
      <p className="mb-4 text-xs text-mute">Kupony rozliczają się automatycznie po potwierdzeniu końcowego wyniku przez ESPN. Przed pierwszym meczem możesz anulować kupon, a w trakcie wykupić go po kwocie z aktualnych kursów.</p>
      {tab === "near" && bets ? <NearList list={near} /> : !bets ? <Skeleton rows={3} /> : list.length ? (
        <div key={tab} className="stagger grid gap-3 2xl:grid-cols-2">{list.slice(0, 200).map((b) => <BetCard key={b.id} bet={b} live={liveMap} cash={cash.quotes.get(b.id)} onChanged={cash.reload} />)}</div>
      ) : <Empty>{tab === "pending" ? "Brak kuponów w grze." : "Brak kuponów."}</Empty>}
    </>
  );
}

function NearList({ list }: { list: NearMiss[] }) {
  if (!list.length) return <Empty>Nie masz kuponów AKO przegranych jednym typem. Wyniki uzupełniają się, gdy skończą się wszystkie mecze z kuponu.</Empty>;
  const sum = list.reduce((a, x) => a + x.wouldPay, 0);
  return (
    <>
      <div className="card mb-4 flex flex-wrap items-end justify-between gap-3 p-5"><div><p className="text-sm text-mute">Tyle przeszło Ci koło nosa</p><p className="num mt-1 text-4xl font-bold leading-none text-warn">{fmtMoney(sum)}</p></div><p className="text-sm text-mute">Kuponów: {list.length}</p></div>
      <div className="stagger grid items-start gap-3 2xl:grid-cols-2">
        {list.map((x) => (
          <div key={x.bet.id}>
            <p className="mb-2 rounded-xl bg-warn/10 px-4 py-2.5 text-sm">Zabrakło: <b>{x.missed.pick_label}</b> ({x.missed.home} – {x.missed.away}). Wpadłoby <b className="num text-base text-warn">{fmtMoney(x.wouldPay)}</b>.</p>
            <BetCard bet={x.bet} />
          </div>
        ))}
      </div>
    </>
  );
}
