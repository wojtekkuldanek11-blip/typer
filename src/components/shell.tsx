"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { BarChart3, CalendarDays, ChevronDown, History, LayoutDashboard, LogOut, Menu, Radio, Search, Settings, Ticket, Trophy, UserRound, Users, Wallet, X } from "lucide-react";
import { useApp, useSlip } from "./providers";
import { LEAGUE_GROUPS, leagueGroup } from "@/lib/leagues";
import { BetSlip } from "./betslip";
import { RecentBets, useWide } from "./recent-bets";
import { Logo } from "./logo";
import { SearchDialog } from "./search";
import { Avatar } from "./group-ui";
import { AnimatedNumber, Flag, LeagueMark } from "./ui";
import { fmtMoney } from "@/lib/format";
import { supabaseBrowser } from "@/lib/supabase/client";
import { usePoll } from "@/lib/hooks";

/* eslint-disable @next/next/no-img-element */

export const NAV = [
  { href: "/", label: "Start", icon: LayoutDashboard },
  { href: "/mecze", label: "Mecze", icon: CalendarDays },
  { href: "/live", label: "LIVE", icon: Radio },
  { href: "/kupony", label: "Kupony", icon: Ticket },
  { href: "/ligi", label: "Ligi i puchary", icon: Trophy },
  { href: "/grupy", label: "Grupy", icon: Users },
  { href: "/historia", label: "Historia", icon: History },
  { href: "/statystyki", label: "Statystyki", icon: BarChart3 },
  { href: "/portfel", label: "Portfel", icon: Wallet },
  { href: "/profil", label: "Mój profil", icon: UserRound },
  { href: "/ustawienia", label: "Ustawienia", icon: Settings },
];

type LeagueItem = { id: string; name: string; country: string; flag: string; logo: string | null; active: boolean };

function isActive(path: string, href: string) {
  if (href === "/ligi") return /^\/(ligi|liga|druzyna)(\/|$)/.test(path);
  if (href === "/mecze") return /^\/mecze?(\/|$)/.test(path);
  return href === "/" ? path === "/" : path.startsWith(href);
}

function LeagueNav() {
  const path = usePathname();
  const sp = useSearchParams();
  const current = path.startsWith("/liga/") ? path.split("/")[2] : path.startsWith("/mecze") ? sp.get("liga") : null;
  const { data } = usePoll<LeagueItem[]>("/api/leagues", 0);
  const list = (data ?? []).filter((l) => l.active);
  if (!list.length) return null;
  return (
    <div className="mt-6 space-y-5 px-3 pb-4">
      {LEAGUE_GROUPS.map((group) => {
        const items = list.filter((l) => leagueGroup(l.id) === group);
        return items.length ? <details key={group} open={group === "Ligi" || items.some((l) => l.id === current)} className="group/d">
      <summary className="mb-1.5 flex cursor-pointer list-none items-center justify-between rounded-lg px-3 py-1 text-xs font-semibold text-mute hover:text-ink [&::-webkit-details-marker]:hidden">{group === "Ligi" ? "Twoje ligi" : group}<ChevronDown size={14} className="transition-transform group-open/d:rotate-180" /></summary>
      <ul className="space-y-0.5">
        {items.map((l) => (
          <li key={l.id}>
            <Link href={`/liga/${l.id}`} className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-semibold transition-all duration-200 hover:translate-x-0.5 ${current === l.id ? "bg-panel2 text-ink" : "text-mute hover:bg-panel hover:text-ink"}`}>
              <LeagueMark name={l.name} logo={l.logo} size={18} />
              <span className="min-w-0 flex-1 truncate">{l.name}</span>
              <img src={l.flag} alt="" className="h-[11px] w-4 flex-none rounded-[2px] object-cover opacity-80" loading="lazy" />
            </Link>
          </li>
        ))}
      </ul>
        </details> : null;
      })}
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { balance, email } = useApp();
  const slip = useSlip();
  const wide = useWide();
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const me = usePoll<{ nick: string; avatar: string | null }>("/api/profile", 0);
  useEffect(() => {
    // „/” otwiera wyszukiwarkę, o ile nikt właśnie nie pisze
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key !== "/" || e.ctrlKey || e.metaKey || /INPUT|TEXTAREA|SELECT/.test(t.tagName)) return;
      e.preventDefault();
      setSearch(true);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  // nowy awatar lub nick od razu widać w pasku
  const { reload: reloadMe } = me;
  useEffect(() => { window.addEventListener("profil", reloadMe); return () => window.removeEventListener("profil", reloadMe); }, [reloadMe]);
  useEffect(() => setMenu(false), [path]);

  const logout = async () => {
    await supabaseBrowser().auth.signOut();
    router.replace("/login");
  };

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-screen flex-col overflow-y-auto border-r border-white/[0.06] bg-[#080b0d]/80 backdrop-blur lg:flex">
        <Link href="/" className="block px-5 pb-5 pt-5"><Logo size={52} /></Link>
        <nav className="space-y-0.5 px-3" aria-label="Główne">
          {NAV.map(({ href, label, icon: Icon }) => {
            const on = isActive(path, href);
            return (
              <Link key={href} href={href} className={`group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-bold transition-all duration-200 ${on ? "bg-gradient-to-r from-accent/[0.18] to-transparent text-ink" : "text-mute hover:bg-panel hover:text-ink"}`}>
                <span className={`absolute inset-y-2.5 left-0 w-[4px] -skew-x-[15deg] bg-accent shadow-[0_0_10px_#76e11f] transition-transform duration-300 ${on ? "scale-y-100" : "scale-y-0"}`} />
                <Icon size={18} className={`transition-transform duration-200 group-hover:scale-110 ${on ? "text-accent" : "group-hover:text-ink"}`} />
                {label}
              </Link>
            );
          })}
        </nav>
        <Suspense fallback={null}><LeagueNav /></Suspense>
        <div className="mt-auto border-t border-line p-4">
          <div className="flex items-center justify-between gap-2 px-1 text-xs text-mute">
            <span className="truncate">{email}</span>
            <button onClick={logout} className="rounded-md p-1.5 hover:bg-panel2 hover:text-ink" aria-label="Wyloguj"><LogOut size={15} /></button>
          </div>
        </div>
      </aside>

      <div className="min-w-0">
        <div className="sticky top-0 z-30 hidden border-b border-white/[0.05] bg-ground/75 backdrop-blur-xl lg:block">
          <div className="mx-auto flex max-w-[1440px] items-center gap-4 px-6 py-3">
            <button onClick={() => setSearch(true)} className="group flex h-11 w-full max-w-md items-center gap-3 rounded-xl border border-line bg-panel/70 px-4 text-sm text-mute transition-colors hover:border-accent/40 hover:text-ink">
              <Search size={17} className="group-hover:text-accent" /> Szukaj drużyny <kbd className="ml-auto rounded-md border border-line bg-ground px-2 py-0.5 font-sans text-[11px]">/</kbd>
            </button>
            <Link href="/portfel" className="slab ml-auto bg-accent px-6 py-2 text-accent-ink transition-[filter] hover:brightness-110" title="Saldo">
              <span className="num text-xl font-bold leading-none">{balance === null ? "–" : <AnimatedNumber value={balance} format={fmtMoney} />}</span>
            </Link>
            <Link href="/profil" className="flex items-center gap-2.5 rounded-xl py-1 pl-1 pr-3 text-sm font-bold transition-colors hover:bg-panel2"><Avatar nick={me.data?.nick || "?"} avatar={me.data?.avatar} size={38} /><span className="max-w-[120px] truncate">{me.data?.nick}</span></Link>
          </div>
        </div>
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-ground/90 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur lg:hidden">
          <Link href="/" aria-label="Start"><Logo size={40} /></Link>
          <div className="flex items-center gap-2">
          <Link href="/portfel" className="num rounded-lg border border-accent/20 bg-accent/[0.08] px-3 py-1.5 text-lg font-semibold leading-none text-accent transition-transform active:scale-95">
            {balance === null ? "–" : <AnimatedNumber value={balance} format={fmtMoney} />}
          </Link>
          <button onClick={() => setSearch(true)} className="grid h-10 w-10 place-items-center rounded-lg text-mute active:scale-95 active:bg-panel2" aria-label="Szukaj drużyny"><Search size={21} /></button>
          <button onClick={() => setMenu(true)} className="grid h-10 w-10 place-items-center rounded-lg text-mute transition-colors active:scale-95 active:bg-panel2" aria-label="Menu" aria-expanded={menu}><Menu size={22} /></button>
          </div>
        </header>

        <div className="mx-auto grid max-w-[1440px] gap-6 px-4 py-6 sm:px-6 xl:grid-cols-[minmax(0,1fr)_340px]">
          <main className="min-w-0 pb-32 lg:pb-8">{children}</main>
          <div className="hidden xl:block">
            {/* kolumna przewija się osobno, więc kupon jest zawsze pod ręką */}
            <div className="no-bar sticky top-[84px] max-h-[calc(100vh-6rem)] space-y-6 overflow-y-auto pb-2">
              <BetSlip />
              {wide && !/^\/(kupony|historia)/.test(path) ? <RecentBets /> : null}
            </div>
          </div>
        </div>
      </div>

      {slip.items.length > 0 && !slip.open ? (
        <button onClick={() => slip.setOpen(true)}
          className="fixed bottom-[calc(84px+env(safe-area-inset-bottom))] left-4 right-4 z-40 flex animate-rise items-center transition-transform active:scale-[.98] justify-between rounded-xl bg-accent px-4 py-3 text-accent-ink shadow-[0_10px_30px_-10px_rgba(118,225,31,.6)] sm:left-auto sm:w-80 lg:bottom-6 xl:hidden">
          <span className="flex items-center gap-2 text-sm font-extrabold"><Ticket size={18} /> Kupon · <span key={slip.items.length} className="inline-block animate-pop">{slip.items.length}</span></span>
          <span className="num text-lg font-bold">{slip.total ? slip.total.toFixed(2) : "…"}</span>
        </button>
      ) : null}
      {slip.open ? (
        <div className="fixed inset-0 z-50 xl:hidden" role="dialog" aria-modal="true">
          <button className="absolute inset-0 animate-fadeIn bg-black/60 backdrop-blur-sm" onClick={() => slip.setOpen(false)} aria-label="Zamknij kupon" />
          <div className="absolute bottom-0 right-0 max-h-[88vh] w-full animate-slideUp overflow-y-auto rounded-t-2xl bg-ground p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:top-0 sm:max-h-none sm:w-[380px] sm:rounded-none">
            <BetSlip onClose={() => slip.setOpen(false)} />
          </div>
        </div>
      ) : null}

      {menu ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button className="absolute inset-0 animate-fadeIn bg-black/60 backdrop-blur-sm" onClick={() => setMenu(false)} aria-label="Zamknij menu" />
          <div className="absolute inset-x-0 bottom-0 animate-slideUp rounded-t-3xl border-t border-line bg-ground px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3">
            <div className="mb-3 flex items-center justify-between"><span className="truncate text-xs text-mute">{email}</span><button onClick={() => setMenu(false)} className="grid h-10 w-10 place-items-center rounded-lg text-mute" aria-label="Zamknij"><X size={20} /></button></div>
            <div className="grid grid-cols-3 gap-2.5">
              {NAV.map(({ href, label, icon: Icon }) => {
                const on = isActive(path, href);
                return <Link key={href} href={href} onClick={() => setMenu(false)} className={`flex min-h-[84px] flex-col items-center justify-center gap-2 rounded-2xl border text-center text-xs font-bold transition-transform active:scale-95 ${on ? "border-accent/40 bg-accent/10 text-accent" : "border-line bg-panel"}`}><Icon size={22} className={on ? "" : "text-mute"} />{label}</Link>;
              })}
              <button onClick={logout} className="flex min-h-[84px] flex-col items-center justify-center gap-2 rounded-2xl border border-line bg-panel text-xs font-bold active:scale-95"><LogOut size={22} className="text-mute" />Wyloguj</button>
            </div>
          </div>
        </div>
      ) : null}

      <nav className="dock lg:hidden" aria-label="Główne">
        {NAV.filter((n) => ["/", "/mecze", "/live", "/kupony", "/grupy"].includes(n.href)).map(({ href, label, icon: Icon }) => {
          const on = isActive(path, href);
          return (
            <Link key={href} href={href} className={`relative flex flex-col items-center gap-0.5 rounded-[18px] py-2 text-[10.5px] font-bold transition-all duration-200 active:scale-95 ${on ? "bg-accent text-accent-ink shadow-[0_6px_20px_-6px_#76e11f]" : "text-mute"}`}>
              <Icon size={20} className={on ? "animate-pop" : ""} />
              {label}
            </Link>
          );
        })}
      </nav>
      <SearchDialog open={search} onClose={() => setSearch(false)} />
    </div>
  );
}

export { Flag };
