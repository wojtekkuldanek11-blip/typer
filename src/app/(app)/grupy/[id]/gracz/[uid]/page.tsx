"use client";
import Link from "next/link";
import { use, useMemo, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { BetCard } from "@/components/bet-card";
import { Empty, ErrorBox, Skeleton, Tabs } from "@/components/ui";
import { ProfileView } from "@/components/profile-ui";
import { usePoll } from "@/lib/hooks";
import type { BetRow } from "@/lib/db-types";
import type { MatchEvent } from "@/lib/types";

type Res = {
  nick: string;
  avatar: string | null;
  balance: number;
  bets: BetRow[];
};

export default function MemberPage({ params }: { params: Promise<{ id: string; uid: string }> }) {
  const { id, uid } = use(params);
  const r = usePoll<Res>(`/api/groups/${id}/members/${uid}`, 60_000);
  const live = usePoll<{ events: MatchEvent[] }>("/api/events?view=live", 30_000);
  const liveMap = useMemo(() => new Map((live.data?.events ?? []).map((e) => [e.id, e])), [live.data]);
  const [tab, setTab] = useState<"pending" | "settled">("pending");

  const back = <Link href={`/grupy/${id}`} className="mb-3 flex items-center gap-1.5 text-sm text-mute hover:text-ink"><ArrowLeft size={16} /> Grupa</Link>;
  if (r.error && !r.data) return <>{back}<ErrorBox>{r.error}</ErrorBox></>;
  if (!r.data) return <>{back}<Skeleton rows={4} /></>;
  const { nick, balance, bets } = r.data;
  const pending = bets.filter((b) => b.status === "pending");
  const list = tab === "pending" ? pending : bets.filter((b) => b.status !== "pending");

  return (
    <>
      {back}
      <ProfileView nick={nick} avatar={r.data.avatar} balance={balance} bets={bets} />

      <div className="mt-5">
        <Tabs value={tab} onChange={setTab} items={[{ id: "pending", label: `W grze (${pending.length})` }, { id: "settled", label: "Rozliczone" }]} />
      </div>
      <div className="mt-4">
        {list.length ? <div className="grid gap-3 2xl:grid-cols-2">{list.map((b) => <BetCard key={b.id} bet={b} live={liveMap} readOnly />)}</div>
          : <Empty>{tab === "pending" ? `${nick} nie ma teraz kuponów w grze.` : "Brak rozliczonych kuponów."}</Empty>}
      </div>
    </>
  );
}
