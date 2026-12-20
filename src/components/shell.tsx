"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { BarChart3, CalendarDays, History, LayoutDashboard, LogOut, Radio, Settings, Ticket, Wallet } from "lucide-react";
import { useApp, useSlip } from "./providers";
import { BetSlip } from "./betslip";
import { fmtMoney } from "@/lib/format";
import { supabaseBrowser } from "@/lib/supabase/client";

export const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/mecze", label: "Mecze", icon: CalendarDays },
  { href: "/live", label: "LIVE", icon: Radio },
  { href: "/kupony", label: "Kupony", icon: Ticket },
  { href: "/historia", label: "Historia", icon: History },
  { href: "/statystyki", label: "Statystyki", icon: BarChart3 },
  { href: "/portfel", label: "Portfel", icon: Wallet },
  { href: "/ustawienia", label: "Ustawienia", icon: Settings },
];

function isActive(path: string, href: string) {
  return href === "/" ? path === "/" : path.startsWith(href);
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
    <div className="min-h-screen lg:grid lg:grid-cols-[232px_minmax(0,1fr)]">
      {/* Sidebar */}
      <aside className="sticky top-0 hidden h-screen flex-col border-r border-line bg-[#0e1013] lg:flex">
        <div className="flex items-center gap-2.5 px-5 py-5">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent text-sm font-black text-accent-ink">T</span>
          <div>
            <div className="text-[15px] font-bold leading-tight">Mój Typer</div>
            <div className="text-[11px] text-mute">wirtualne typowanie</div>
          </div>
        </div>
        <nav className="flex-1 space-y-0.5 px-3">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                isActive(path, href) ? "bg-panel2 text-ink" : "text-mute hover:bg-panel hover:text-ink"
              }`}
            >
              <Icon size={18} className={isActive(path, href) ? "text-accent" : ""} />
              {label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-line p-4">
          <div className="text-xs text-mute">Saldo</div>
          <div className="num text-xl font-semibold text-accent">{balance === null ? "–" : fmtMoney(balance)}</div>
          <div className="mt-3 flex items-center justify-between gap-2 text-xs text-mute">
            <span className="truncate">{email}</span>
            <button onClick={logout} className="rounded-md p-1.5 hover:bg-panel2 hover:text-ink" aria-label="Wyloguj">
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </aside>

      <div className="min-w-0">
        {/* Top bar (telefon) */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-base/90 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur lg:hidden">
          <div className="flex items-center gap-2">
            <span className="grid h-7 w-7 place-items-center rounded-md bg-accent text-xs font-black text-accent-ink">T</span>
            <span className="font-bold">Mój Typer</span>
          </div>
          <Link href="/portfel" className="num rounded-lg border border-line bg-panel px-3 py-1.5 text-sm font-semibold text-accent">
            {balance === null ? "–" : fmtMoney(balance)}
          </Link>
        </header>

        <div className="mx-auto grid max-w-[1400px] gap-6 px-4 py-6 sm:px-6 xl:grid-cols-[minmax(0,1fr)_340px]">
          <main className="min-w-0 pb-24 lg:pb-8">{children}</main>
          <div className="hidden xl:block">
            <div className="sticky top-6"><BetSlip /></div>
          </div>
        </div>
      </div>

      {/* Kupon na mniejszych ekranach */}
      {slip.items.length > 0 && !slip.open ? (
        <button
          onClick={() => slip.setOpen(true)}
          className="fixed bottom-20 right-4 z-40 flex items-center gap-2 rounded-full bg-accent px-5 py-3 text-sm font-bold text-accent-ink shadow-2xl lg:bottom-6 xl:hidden"
        >
          <Ticket size={18} /> Kupon ({slip.items.length})
        </button>
      ) : null}
      {slip.open ? (
        <div className="fixed inset-0 z-50 xl:hidden" role="dialog" aria-modal="true">
          <button className="absolute inset-0 bg-black/60" onClick={() => slip.setOpen(false)} aria-label="Zamknij kupon" />
          <div className="absolute bottom-0 right-0 max-h-[88vh] w-full overflow-y-auto rounded-t-2xl bg-base p-3 sm:top-0 sm:max-h-none sm:w-[380px] sm:rounded-none">
            <BetSlip onClose={() => slip.setOpen(false)} />
          </div>
        </div>
      ) : null}

      {/* Dolna nawigacja (telefon) */}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-[#0e1013]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        {NAV.filter((n) => ["/", "/mecze", "/live", "/kupony", "/portfel"].includes(n.href)).map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium ${isActive(path, href) ? "text-accent" : "text-mute"}`}>
            <Icon size={20} />
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
