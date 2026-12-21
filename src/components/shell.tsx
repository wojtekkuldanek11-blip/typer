"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { BarChart3, CalendarDays, History, LayoutDashboard, LogOut, Radio, Settings, Ticket, Users, Wallet } from "lucide-react";
import { useApp, useSlip } from "./providers";
import { BetSlip } from "./betslip";
import { AnimatedNumber, Flag, LeagueMark } from "./ui";
import { fmtMoney } from "@/lib/format";
import { supabaseBrowser } from "@/lib/supabase/client";
import { usePoll } from "@/lib/hooks";

/* eslint-disable @next/next/no-img-element */

export const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/mecze", label: "Mecze", icon: CalendarDays },
  { href: "/live", label: "LIVE", icon: Radio },
  { href: "/kupony", label: "Kupony", icon: Ticket },
  { href: "/grupy", label: "Grupy", icon: Users },
  { href: "/historia", label: "Historia", icon: History },
  { href: "/statystyki", label: "Statystyki", icon: BarChart3 },
  { href: "/portfel", label: "Portfel", icon: Wallet },
  { href: "/ustawienia", label: "Ustawienia", icon: Settings },
];

type LeagueItem = { id: string; name: string; country: string; flag: string; logo: string | null; active: boolean };

function isActive(path: string, href: string) {
  return href === "/" ? path === "/" : path.startsWith(href);
}

function Logo({ small }: { small?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <span className={`grid place-items-center rounded-lg bg-accent text-accent-ink ${small ? "h-7 w-7" : "h-8 w-8"}`}>
        <svg viewBox="0 0 24 24" className={small ? "h-4 w-4" : "h-[18px] w-[18px]"} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
          <rect x="3" y="5" width="18" height="14" rx="2" /><path d="M12 5v14M3 12h3M18 12h3" /><circle cx="12" cy="12" r="2.4" />
        </svg>
      </span>
      <span className={`font-extrabold tracking-tight ${small ? "text-[15px]" : "text-base"}`}>Mój Typer</span>
    </span>
  );
}

function LeagueNav() {
  const path = usePathname();
  const sp = useSearchParams();
  const current = path.startsWith("/mecze") ? sp.get("liga") : null;
  const { data } = usePoll<LeagueItem[]>("/api/leagues", 0);
  const list = (data ?? []).filter((l) => l.active);
  if (!list.length) return null;
  return (
    <div className="mt-6 px-3">
      <div className="mb-1.5 px-3 text-xs font-semibold text-mute">Twoje ligi</div>
      <ul className="space-y-0.5">
        {list.map((l) => (
          <li key={l.id}>
            <Link href={`/mecze?liga=${l.id}`} className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-semibold transition-all duration-200 hover:translate-x-0.5 ${current === l.id ? "bg-panel2 text-ink" : "text-mute hover:bg-panel hover:text-ink"}`}>
              <LeagueMark name={l.name} logo={l.logo} size={18} />
              <span className="min-w-0 flex-1 truncate">{l.name}</span>
              <img src={l.flag} alt="" className="h-[11px] w-4 flex-none rounded-[2px] object-cover opacity-80" loading="lazy" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { balance, email } = useApp();
  const slip = useSlip();

  const logout = async () => {
    await supabaseBrowser().auth.signOut();
    router.replace("/login");
  };

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-screen flex-col overflow-y-auto border-r border-line bg-[#0b0e11]/80 backdrop-blur lg:flex">
        <div className="px-5 pb-4 pt-5"><Logo /></div>
        <nav className="space-y-0.5 px-3" aria-label="Główne">
          {NAV.map(({ href, label, icon: Icon }) => {
            const on = isActive(path, href);
            return (
              <Link key={href} href={href} className={`group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-bold transition-all duration-200 ${on ? "bg-gradient-to-r from-accent/[0.14] to-transparent text-ink" : "text-mute hover:bg-panel hover:text-ink"}`}>
                <span className={`absolute inset-y-2 left-0 w-[3px] rounded-r bg-accent shadow-[0_0_10px_#2bd283] transition-transform duration-300 ${on ? "scale-y-100" : "scale-y-0"}`} />
                <Icon size={18} className={`transition-transform duration-200 group-hover:scale-110 ${on ? "text-accent" : "group-hover:text-ink"}`} />
                {label}
              </Link>
            );
          })}
        </nav>
        <Suspense fallback={null}><LeagueNav /></Suspense>
        <div className="mt-auto border-t border-line p-4">
          <Link href="/portfel" className="group relative block overflow-hidden rounded-xl border border-accent/15 bg-gradient-to-br from-accent/[0.12] via-panel to-panel px-4 py-3 transition-all duration-200 hover:border-accent/40 hover:shadow-glow">
            <span className="pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full bg-accent/20 blur-2xl transition-transform duration-500 group-hover:scale-150" aria-hidden />
            <div className="relative text-xs font-semibold text-mute">Saldo</div>
            <div className="num relative text-[26px] font-semibold leading-tight text-accent">{balance === null ? "–" : <AnimatedNumber value={balance} format={fmtMoney} />}</div>
            <div className="relative text-[11px] text-mute">wirtualnych monet</div>
          </Link>
          <div className="mt-3 flex items-center justify-between gap-2 px-1 text-xs text-mute">
            <span className="truncate">{email}</span>
            <button onClick={logout} className="rounded-md p-1.5 hover:bg-panel2 hover:text-ink" aria-label="Wyloguj"><LogOut size={15} /></button>
          </div>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-ground/90 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur lg:hidden">
          <Logo small />
          <Link href="/portfel" className="num rounded-lg border border-accent/20 bg-accent/[0.08] px-3 py-1.5 text-lg font-semibold leading-none text-accent transition-transform active:scale-95">
            {balance === null ? "–" : <AnimatedNumber value={balance} format={fmtMoney} />}
          </Link>
        </header>

        <div className="mx-auto grid max-w-[1440px] gap-6 px-4 py-6 sm:px-6 xl:grid-cols-[minmax(0,1fr)_340px]">
          <main className="min-w-0 pb-28 lg:pb-8">{children}</main>
          <div className="hidden xl:block"><div className="sticky top-6"><BetSlip /></div></div>
        </div>
      </div>

      {slip.items.length > 0 && !slip.open ? (
        <button onClick={() => slip.setOpen(true)}
          className="fixed bottom-[calc(76px+env(safe-area-inset-bottom))] left-4 right-4 z-40 flex animate-rise items-center transition-transform active:scale-[.98] justify-between rounded-xl bg-accent px-4 py-3 text-accent-ink shadow-[0_10px_30px_-10px_rgba(43,210,131,.6)] sm:left-auto sm:w-80 lg:bottom-6 xl:hidden">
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

      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-[#0b0e11]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" aria-label="Główne">
        {NAV.filter((n) => ["/", "/mecze", "/live", "/kupony", "/grupy"].includes(n.href)).map(({ href, label, icon: Icon }) => {
          const on = isActive(path, href);
          return (
            <Link key={href} href={href} className={`relative flex flex-col items-center gap-1 py-2.5 text-[11px] font-bold transition-colors active:scale-95 ${on ? "text-accent" : "text-mute"}`}>
              <span className={`absolute top-0 h-[2px] w-8 rounded-b bg-accent shadow-[0_0_10px_#2bd283] transition-transform duration-300 ${on ? "scale-x-100" : "scale-x-0"}`} aria-hidden />
              <Icon size={20} className={on ? "animate-pop" : ""} />
              {label === "Dashboard" ? "Start" : label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

export { Flag };
