"use client";
import Link from "next/link";
import { use, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, ChevronRight, Copy, LogOut, Share2, Swords, Trophy } from "lucide-react";
import { useApp } from "@/components/providers";
import { BetCard } from "@/components/bet-card";
import { Empty, ErrorBox, Freshness, Skeleton, Tabs } from "@/components/ui";
import { Avatar, AvatarCtx, Form, Place, Section, timeLeft } from "@/components/group-ui";
import { Pools, Season } from "@/components/play/season";
import { Typer } from "@/components/play/typer";
import { Duels, Shared } from "@/components/play/games";
import { BetSocial, Chat } from "@/components/play/social";
import { usePlay } from "@/components/play/use-play";
import type { Social } from "@/lib/play-types";
import { fmtDateTime, fmtMoney, fmtSigned } from "@/lib/format";
import { BRAND } from "@/lib/brand";
import { postJson, usePoll } from "@/lib/hooks";
import type { ChallengeView, GroupDetail, Period } from "@/lib/group-types";
import type { MatchEvent } from "@/lib/types";

type Tab = "tabela" | "sezon" | "typer" | "pojedynki" | "wspolny" | "czat" | "kupony" | "wyzwania" | "sezonowe";
const TABS: Tab[] = ["tabela", "sezon", "typer", "pojedynki", "wspolny", "czat", "kupony", "wyzwania", "sezonowe"];

export default function GroupPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { toast, refresh } = useApp();
  const [period, setPeriod] = useState<Period>("all");
  const [tab, setTabState] = useState<Tab>("tabela");
  // zakładka jest w adresie, więc powiadomienie otwiera od razu właściwą
  useEffect(() => {
    const t = new URLSearchParams(location.search).get("tab") as Tab;
    if (TABS.includes(t)) setTabState(t);
  }, []);
  const setTab = (t: Tab) => { setTabState(t); window.history.replaceState(null, "", `/grupy/${id}${t === "tabela" ? "" : `?tab=${t}`}`); };
  const g = usePoll<GroupDetail>(`/api/groups/${id}?period=${period}`, 60_000);
  const live = usePoll<{ events: MatchEvent[] }>(tab === "kupony" ? "/api/events?view=live" : null, 30_000);
  const liveMap = useMemo(() => new Map((live.data?.events ?? []).map((e) => [e.id, e])), [live.data]);
  const [copied, setCopied] = useState(false);

  const post = async (body: object, ok: string) => {
    const res = await postJson(`/api/groups/${id}`, body);
    if (!res.ok) { toast(res.data.error ?? "Nie udało się", "err"); return false; }
    toast(ok, "ok");
    g.reload();
    refresh();
    return true;
  };

  const share = async () => {
    if (!g.data) return;
    const url = `${location.origin}/grupy?kod=${g.data.code}`;
    const text = `Dołącz do mojej grupy „${g.data.name}” w aplikacji ${BRAND}. Kod: ${g.data.code}`;
    try {
      if (navigator.share) await navigator.share({ title: BRAND, text, url });
      else { await navigator.clipboard.writeText(`${text}\n${url}`); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    } catch { /* anulowane */ }
  };

  const leave = async () => {
    if (!confirm("Na pewno wyjść z grupy?")) return;
    if (await post({ action: "leave" }, "Wyszedłeś z grupy")) router.replace("/grupy");
  };

  if (g.error && !g.data) return <><BackLink /><ErrorBox>{g.error}</ErrorBox></>;
  if (!g.data) return <><BackLink /><Skeleton rows={5} /></>;
  const d = g.data;
  const open = d.challenges.filter((c) => c.status === "open");

  return (
    <AvatarCtx.Provider value={new Map(d.table.map((m) => [m.nick, m.avatar]))}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <BackLink />
        <Freshness updatedAt={g.updatedAt} error={g.error} loading={g.loading} onReload={g.reload} />
      </div>

      <header className="card relative overflow-hidden p-5">
        <div className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-accent/10 blur-3xl" aria-hidden />
        <div className="relative flex items-center gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="truncate display pr-2 text-[32px] sm:text-[42px]">{d.name}</h1>
            <div className="mt-2 flex -space-x-2">
              {d.table.slice(0, 8).map((m) => <span key={m.userId} className="rounded-full ring-2 ring-panel" title={m.nick}><Avatar nick={m.nick} size={30} /></span>)}
              <span className="self-center whitespace-nowrap pl-4 text-sm text-mute">{d.table.length} {d.table.length === 1 ? "osoba" : d.table.length < 5 ? "osoby" : "osób"}</span>
            </div>
          </div>
          <div className="flex flex-none flex-col items-stretch gap-2 sm:flex-row sm:items-center">
            <div className="rounded-lg border border-line bg-ground px-3 py-1.5 text-center">
              <div className="text-[10px] font-semibold text-mute">Kod zaproszenia</div>
              <div className="num text-xl font-bold tracking-[0.2em]">{d.code}</div>
            </div>
            <button className="btn-primary" onClick={share}>{copied ? <Check size={16} /> : typeof navigator !== "undefined" && "share" in navigator ? <Share2 size={16} /> : <Copy size={16} />} {copied ? "Skopiowano" : "Zaproś"}</button>
          </div>
        </div>
      </header>

      <div className="mt-5">
        <Tabs value={tab} onChange={setTab} items={[
          { id: "tabela", label: "Tabela" },
          { id: "sezon", label: "Sezon" },
          { id: "typer", label: "Typer" },
          { id: "pojedynki", label: "Pojedynki" },
          { id: "wspolny", label: "Wspólny kupon" },
          { id: "czat", label: "Czat" },
          { id: "kupony", label: "Kupony" },
          { id: "wyzwania", label: <span className="flex items-center gap-1.5">Wyzwania {open.length ? <span className="num rounded bg-accent/20 px-1.5 text-xs text-accent">{open.length}</span> : null}</span> },
          { id: "sezonowe", label: "Typy sezonu" },
        ]} />
      </div>

      {tab === "tabela" ? <Table d={d} period={period} setPeriod={setPeriod} groupId={id} /> : null}
      {tab === "wyzwania" ? <Challenges d={d} post={post} /> : null}
      {tab === "sezon" ? <Season group={id} /> : null}
      {tab === "typer" ? <Typer group={id} /> : null}
      {tab === "pojedynki" ? <Duels group={id} /> : null}
      {tab === "wspolny" ? <Shared group={id} /> : null}
      {tab === "czat" ? <Chat group={id} owner={d.isOwner} /> : null}
      {tab === "sezonowe" ? <Pools group={id} /> : null}
      {tab === "kupony" ? <Activity d={d} live={liveMap} /> : null}

      <div className="mt-10 border-t border-line pt-4">
        <button className="flex items-center gap-2 text-sm font-semibold text-mute hover:text-loss" onClick={leave}><LogOut size={15} /> Wyjdź z grupy</button>
      </div>
    </AvatarCtx.Provider>
  );
}

/** Kupony wszystkich z grupy, z reakcjami i komentarzami. */
function Activity({ d, live }: { d: GroupDetail; live: Map<string, MatchEvent> }) {
  const social = usePlay<Social>(d.id, "social", 20_000);
  return (
    <Section title="Ostatnie kupony w grupie">
      {d.activity.length ? (
        <div className="grid items-start gap-x-4 gap-y-6 2xl:grid-cols-2">
          {d.activity.map((b) => (
            <div key={b.id}>
              <Link href={`/grupy/${d.id}/gracz/${b.user_id}`} className="mb-2 flex items-center gap-2 text-sm font-bold hover:text-accent"><Avatar nick={b.nick} size={26} /> {b.nick}</Link>
              <BetCard bet={b} live={live} readOnly />
              <BetSocial bet={b.id} data={social.data} act={social.act} owner={d.isOwner} />
            </div>
          ))}
        </div>
      ) : <Empty>Nikt jeszcze nie postawił kuponu.</Empty>}
    </Section>
  );
}

function BackLink() {
  return <Link href="/grupy" className="flex items-center gap-1.5 text-sm text-mute hover:text-ink"><ArrowLeft size={16} /> Grupy</Link>;
}

function Table({ d, period, setPeriod, groupId }: { d: GroupDetail; period: Period; setPeriod: (p: Period) => void; groupId: string }) {
  return (
    <Section
      title="Tabela zysków"
      right={
        <div className="flex gap-1.5">
          {([["7", "7 dni"], ["30", "30 dni"], ["all", "Cały czas"]] as [Period, string][]).map(([p, l]) => (
            <button key={p} className={`chip ${period === p ? "chip-on" : ""}`} onClick={() => setPeriod(p)}>{l}</button>
          ))}
        </div>
      }
    >
      {d.table.length >= 2 ? <Podium d={d} groupId={groupId} /> : null}
      <div className="card overflow-hidden">
        <div className="hidden grid-cols-[44px_minmax(0,1fr)_110px_80px_80px_90px_110px_20px] items-center gap-3 border-b border-line px-4 py-2 text-xs font-semibold text-mute md:grid">
          <span>#</span><span>Gracz</span><span>Forma</span><span className="text-right">Kupony</span><span className="text-right">Trafione</span><span className="text-right">ROI</span><span className="text-right">Zysk</span><span />
        </div>
        <ol className="stagger">
          {d.table.map((m, i) => (
            <li key={m.userId} className="border-b border-line last:border-0">
              <Link href={`/grupy/${groupId}/gracz/${m.userId}`} className={`grid grid-cols-[32px_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 transition-colors hover:bg-panel2/60 md:grid-cols-[44px_minmax(0,1fr)_110px_80px_80px_90px_110px_20px] ${m.me ? "bg-accent/[0.04]" : ""}`}>
                <Place n={i + 1} />
                <span className="flex min-w-0 items-center gap-3">
                  <Avatar nick={m.nick} size={36} ring={m.me} />
                  <span className="min-w-0">
                    <span className="block truncate font-bold">{m.nick}{m.me ? <span className="ml-1.5 text-xs font-semibold text-accent">Ty</span> : null}</span>
                    <span className="block text-xs text-mute">
                      saldo <span className="num text-ink/80">{fmtMoney(m.balance)}</span>
                      {m.pending ? <> · {m.pending} w grze</> : null}
                    </span>
                    <span className="mt-1 block md:hidden"><Form form={m.form} /></span>
                  </span>
                </span>
                <span className="hidden md:block"><Form form={m.form} /></span>
                <span className="num hidden text-right text-lg md:block">{m.bets}</span>
                <span className="num hidden text-right text-lg md:block">{m.won + m.lost ? `${Math.round(m.winRate * 100)}%` : "–"}</span>
                <span className={`num hidden text-right text-lg md:block ${m.roi > 0 ? "text-win" : m.roi < 0 ? "text-loss" : "text-mute"}`}>{m.won + m.lost ? `${m.roi > 0 ? "+" : ""}${(m.roi * 100).toFixed(1)}%` : "–"}</span>
                <span className="text-right">
                  <span className={`num block text-xl font-bold leading-none ${m.profit > 0 ? "text-win" : m.profit < 0 ? "text-loss" : "text-mute"}`}>{fmtSigned(m.profit)}</span>
                  <span className="mt-1 block text-[11px] text-mute md:hidden">{m.bets} kup. · {m.won + m.lost ? `${Math.round(m.winRate * 100)}%` : "–"}</span>
                </span>
                <ChevronRight size={16} className="hidden text-mute md:block" />
              </Link>
            </li>
          ))}
        </ol>
      </div>
      <p className="mt-2 text-xs text-mute">Zysk = wypłaty − stawki z rozliczonych kuponów {period === "all" ? "od początku" : `postawionych w ostatnich ${period} dniach`}. Kliknij gracza, żeby zobaczyć jego kupony.</p>
    </Section>
  );
}

/** Podium dla trzech najlepszych – wysokość słupka zależy od miejsca. */
function Podium({ d, groupId }: { d: GroupDetail; groupId: string }) {
  const top = d.table.slice(0, 3);
  const order = top.length === 3 ? [top[1], top[0], top[2]] : [top[1], top[0]];
  const height = (m: (typeof top)[number]) => (m === top[0] ? 132 : m === top[1] ? 96 : 72);
  const tone = (m: (typeof top)[number]) => (m === top[0] ? "from-warn/40 to-warn/5 border-warn/40" : m === top[1] ? "from-[#c3ccd6]/30 to-[#c3ccd6]/5 border-[#c3ccd6]/30" : "from-[#c98a54]/30 to-[#c98a54]/5 border-[#c98a54]/30");
  return (
    <div className="card relative mb-4 overflow-hidden px-4 pt-10">
      <span className="pointer-events-none absolute left-1/2 top-0 h-40 w-72 -translate-x-1/2 rounded-full bg-warn/10 blur-3xl" aria-hidden />
      <div className="relative mx-auto flex max-w-lg items-end justify-center gap-3 sm:gap-5">
        {order.map((m, i) => {
          const place = top.indexOf(m) + 1;
          return (
            <Link key={m.userId} href={`/grupy/${groupId}/gracz/${m.userId}`} className="group flex w-1/3 max-w-[150px] flex-col items-center">
              <span className="relative mb-2 transition-transform duration-300 group-hover:-translate-y-1.5" style={{ animation: `rise .5s ${200 + i * 120}ms both cubic-bezier(.2,.8,.2,1)` }}>
                {place === 1 ? <Trophy size={20} className="absolute -top-6 left-1/2 -translate-x-1/2 animate-pop text-warn drop-shadow-[0_0_8px_#f5b83d]" /> : null}
                <Avatar nick={m.nick} size={place === 1 ? 58 : 46} ring={m.me} />
              </span>
              <span className="max-w-full truncate text-sm font-extrabold">{m.nick}</span>
              <span className={`num mb-2 text-base font-bold ${m.profit > 0 ? "text-win" : m.profit < 0 ? "text-loss" : "text-mute"}`}>{fmtSigned(m.profit)}</span>
              <span
                className={`grid w-full origin-bottom animate-grow place-items-start justify-center rounded-t-lg border border-b-0 bg-gradient-to-b pt-2 ${tone(m)}`}
                style={{ height: height(m), animationDelay: `${i * 120}ms` }}
              >
                <span className="num text-3xl font-bold text-ink/80">{place}</span>
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

const DURATIONS: { id: string; label: string; ends: () => Date }[] = [
  { id: "day", label: "Do końca dnia", ends: () => { const d = new Date(); d.setHours(23, 59, 0, 0); return d; } },
  { id: "weekend", label: "Do niedzieli", ends: () => { const d = new Date(); d.setDate(d.getDate() + ((7 - d.getDay()) % 7)); d.setHours(23, 59, 0, 0); return d; } },
  { id: "7", label: "7 dni", ends: () => new Date(Date.now() + 7 * 86400_000) },
  { id: "30", label: "30 dni", ends: () => new Date(Date.now() + 30 * 86400_000) },
];

function Challenges({ d, post }: { d: GroupDetail; post: (b: object, ok: string) => Promise<boolean> }) {
  const [title, setTitle] = useState("");
  const [dur, setDur] = useState("weekend");
  const [fee, setFee] = useState("100");
  const [busy, setBusy] = useState(false);
  const ends = DURATIONS.find((x) => x.id === dur)!.ends();
  const tooShort = ends.getTime() - Date.now() < 15 * 60_000;

  const create = async () => {
    setBusy(true);
    const ok = await post({ action: "challenge", title: title || "Kto więcej zarobi", endsAt: ends.toISOString(), fee: Number(fee.replace(",", ".")) || 0 }, "Wyzwanie utworzone");
    setBusy(false);
    if (ok) setTitle("");
  };

  return (
    <>
      <Section title="Wyzwania">
        {d.challenges.length ? (
          <div className="grid gap-3 xl:grid-cols-2">{d.challenges.map((c) => <ChallengeCard key={c.id} c={c} post={post} />)}</div>
        ) : <Empty>Brak wyzwań. Utwórz pierwsze poniżej.</Empty>}
      </Section>

      <Section title="Nowe wyzwanie">
        <form className="card card-pad" onSubmit={(e) => { e.preventDefault(); create(); }}>
          <p className="mb-4 text-sm text-mute">Wygrywa osoba z największym zyskiem z kuponów postawionych w czasie wyzwania. Pula z wpisowego trafia do zwycięzcy (przy remisie dzielona). Jeśli zagra tylko jedna osoba, wpisowe wraca.</p>
          <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div>
              <label className="label" htmlFor="ctitle">Nazwa</label>
              <input id="ctitle" className="input" placeholder="Kto więcej zarobi" value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="cfee">Wpisowe (wirtualne monety)</label>
              <input id="cfee" className="input num" inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {["0", "100", "500", "1000"].map((v) => <button type="button" key={v} className={`chip ${fee === v ? "chip-on" : ""}`} onClick={() => setFee(v)}>{v === "0" ? "Bez wpisowego" : v}</button>)}
              </div>
            </div>
          </div>
          <div className="mt-4">
            <span className="label">Czas trwania</span>
            <div className="flex flex-wrap gap-1.5">
              {DURATIONS.map((x) => <button type="button" key={x.id} className={`chip ${dur === x.id ? "chip-on" : ""}`} onClick={() => setDur(x.id)}>{x.label}</button>)}
            </div>
            <p className="mt-2 text-xs text-mute">Koniec: {fmtDateTime(ends.toISOString())}{tooShort ? " – za mało czasu, wybierz dłuższy okres" : ""}</p>
          </div>
          <button className="btn-primary mt-4 w-full sm:w-auto" disabled={busy || tooShort}><Swords size={16} /> Utwórz i dołącz</button>
        </form>
      </Section>
    </>
  );
}

function ChallengeCard({ c, post }: { c: ChallengeView; post: (b: object, ok: string) => Promise<boolean> }) {
  const ended = Date.parse(c.endsAt) <= Date.now();
  const status = c.status === "finished" ? "Zakończone" : ended ? "Czeka na rozliczenie kuponów" : `Zostało ${timeLeft(c.endsAt)}`;
  const winner = c.status === "finished" ? c.entries.filter((e) => e.prize > 0 || (e.place === 1 && e.bets > 0)) : [];
  return (
    <article className={`card overflow-hidden ${c.status === "open" && !ended ? "border-accent/30" : ""}`}>
      <header className="flex items-start justify-between gap-3 border-b border-line p-4">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 truncate text-base font-extrabold">
            {c.status === "finished" ? <Trophy size={17} className="shrink-0 text-warn" /> : <Swords size={17} className="shrink-0 text-accent" />}
            {c.title}
          </h3>
          <p className="mt-0.5 text-xs text-mute">od {c.createdBy} · {fmtDateTime(c.startsAt)} – {fmtDateTime(c.endsAt)}</p>
        </div>
        <div className="shrink-0 text-right">
          <div className="text-[11px] font-semibold text-mute">Pula</div>
          <div className="num text-xl font-bold text-warn">{c.pot ? fmtMoney(c.pot) : "–"}</div>
        </div>
      </header>
      <div className={`px-4 py-2 text-xs font-semibold ${c.status === "finished" ? "text-mute" : ended ? "text-warn" : "text-accent"}`}>
        {status}
        {winner.length ? <span className="text-ink"> · wygrywa {winner.map((w) => w.nick).join(" i ")}</span> : null}
      </div>
      <ol className="px-2 pb-2">
        {c.entries.map((e, i) => (
          <li key={e.userId} className={`flex items-center gap-3 rounded-lg px-2 py-2 ${e.me ? "bg-accent/[0.05]" : ""}`}>
            <Place n={c.status === "finished" ? e.place ?? i + 1 : i + 1} />
            <Avatar nick={e.nick} size={28} />
            <span className="min-w-0 flex-1">
              <span className={`block truncate text-sm font-bold ${e.me ? "text-accent" : ""}`}>{e.nick}</span>
              <span className="block text-[11px] text-mute">{e.bets} rozl.{e.pending ? ` · ${e.pending} w grze` : ""}</span>
            </span>
            <span className={`num w-24 text-right text-lg font-bold ${e.profit > 0 ? "text-win" : e.profit < 0 ? "text-loss" : "text-mute"}`}>{fmtSigned(e.profit)}</span>
            {e.prize > 0 ? <span className="num text-sm font-bold text-warn">+{fmtMoney(e.prize)}</span> : null}
          </li>
        ))}
      </ol>
      {c.status === "open" && !ended && (!c.joined || (c.mine && c.entries.length === 1)) ? (
        <footer className="flex flex-wrap gap-2 border-t border-line p-3">
          {!c.joined ? (
            <button className="btn-primary flex-1" onClick={() => post({ action: "joinChallenge", challengeId: c.id }, "Dołączono do wyzwania")}>
              Dołącz{c.fee ? ` · wpisowe ${fmtMoney(c.fee)}` : ""}
            </button>
          ) : null}
          {c.mine && c.entries.length === 1 ? (
            <button className="btn-ghost" onClick={() => post({ action: "cancelChallenge", challengeId: c.id }, "Wyzwanie usunięte, wpisowe wróciło")}>Usuń wyzwanie</button>
          ) : null}
        </footer>
      ) : null}
      {c.status === "open" && !ended && c.joined ? <p className="border-t border-line px-4 py-2 text-[11px] text-mute">Liczą się Twoje kupony postawione od chwili dołączenia do końca wyzwania.</p> : null}
    </article>
  );
}
