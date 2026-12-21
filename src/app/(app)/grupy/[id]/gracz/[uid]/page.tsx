"use client";
import Link from "next/link";
import { use, useMemo, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { BetCard } from "@/components/bet-card";
import { Empty, ErrorBox, Skeleton, Stat, Tabs } from "@/components/ui";
import { Avatar, Form } from "@/components/group-ui";
import { fmtMoney, fmtOdds, fmtSigned } from "@/lib/format";
import { usePoll } from "@/lib/hooks";
import type { BetRow } from "@/lib/db-types";
import type { MatchEvent } from "@/lib/types";

type Res = {
  nick: string;
  balance: number;
  stats: { total: number; won: number; lost: number; pending: number; inPlay: number; profit: number; roi: number; winRate: number; avgOdds: number; bestOdds: number; form: ("W" | "L")[] };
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
  const { nick, balance, stats: s, bets } = r.data;
  const pending = bets.filter((b) => b.status === "pending");
  const list = tab === "pending" ? pending : bets.filter((b) => b.status !== "pending");

  return (
    <>
      {back}
      <header className="card card-pad">
        <div className="flex items-center gap-4">
          <Avatar nick={nick} size={56} />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[26px] font-extrabold leading-tight tracking-tight">{nick}</h1>
            <div className="mt-1 flex items-center gap-3 text-sm text-mute">Saldo <span className="num text-lg text-accent">{fmtMoney(balance)}</span></div>
          </div>
          <div className="hidden sm:block"><div className="mb-1 text-right text-xs font-semibold text-mute">Forma</div><Form form={s.form} /></div>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-5 border-t border-line pt-4 sm:grid-cols-4">
          <Stat label="Zysk" value={fmtSigned(s.profit)} tone={s.profit > 0 ? "pos" : s.profit < 0 ? "neg" : null} hint={`ROI ${(s.roi * 100).toFixed(1)}%`} />
          <Stat label="Trafione" value={s.won + s.lost ? `${Math.round(s.winRate * 100)}%` : "–"} hint={`${s.won} wygr. / ${s.lost} przegr.`} />
          <Stat label="W grze" value={fmtMoney(s.inPlay)} hint={`${s.pending} ${s.pending === 1 ? "kupon" : s.pending % 10 >= 2 && s.pending % 10 <= 4 && (s.pending % 100 < 10 || s.pending % 100 >= 20) ? "kupony" : "kuponów"}`} />
          <Stat label="Najwyższy trafiony kurs" value={s.bestOdds ? fmtOdds(s.bestOdds) : "–"} hint={s.avgOdds ? `średni ${fmtOdds(s.avgOdds)}` : undefined} />
        </div>
      </header>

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
