"use client";
import { ArrowDown, ArrowUp, Ticket, Trash2, X } from "lucide-react";
import { useApp, useSlip } from "./providers";
import { fmtMoney, fmtOdds, fmtTime, dayLabel } from "@/lib/format";
import { taxBreakdown } from "@/lib/settings";

export function BetSlip({ onClose }: { onClose?: () => void }) {
  const slip = useSlip();
  const { balance, settings } = useApp();
  const plain = slip.items.reduce((a, i) => a * i.odds, 1);
  const total = slip.total;
  const stake = Number(String(slip.stake).replace(",", ".")) || 0;
  const tax = taxBreakdown(stake, total || 0, settings);
  const tooMuch = balance !== null && stake > balance;
  const live = slip.items.some((i) => Date.parse(i.kickoff) <= Date.now());
  const sameGame = new Set(slip.items.map((i) => i.event_id)).size < slip.items.length;

  return (
    <section className="card overflow-hidden">
      <header className="flex items-center justify-between border-b border-line px-4 py-3">
        <div className="flex items-center gap-2 font-bold">
          <Ticket size={18} className="text-accent" /> Kupon
          {slip.items.length ? (
            <span className="rounded-full bg-panel2 px-2 py-0.5 text-xs text-mute">
              {slip.items.length > 1 ? `${sameGame ? "Kreator / AKO" : "AKO"} · ${slip.items.length}` : "Pojedynczy"}
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-1">
          {slip.items.length ? (
            <button onClick={slip.clear} className="rounded-md p-2 text-mute hover:bg-panel2 hover:text-ink" aria-label="Wyczyść kupon"><Trash2 size={16} /></button>
          ) : null}
          {onClose ? <button onClick={onClose} className="rounded-md p-2 text-mute hover:bg-panel2 hover:text-ink" aria-label="Zamknij"><X size={18} /></button> : null}
        </div>
      </header>

      {!slip.items.length ? (
        <div className="px-5 py-8 text-center">
          <p className="text-sm font-semibold">Kupon jest pusty</p>
          <p className="mt-1 text-xs leading-relaxed text-mute">Kliknij kurs przy meczu, żeby dodać typ. Typy z różnych meczów tworzą kupon AKO, a z jednego meczu – kreator zakładów.</p>
        </div>
      ) : (
        <>
          <ul className="max-h-[46vh] divide-y divide-line overflow-y-auto">
            {slip.items.map((i) => (
              <li key={i.key} className={`animate-rise px-4 py-3 transition-colors hover:bg-white/[0.02] ${i.changed === "gone" ? "bg-loss/10" : ""}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold">{i.pick_label}</div>
                    <div className="truncate text-xs text-mute">{i.market_label}</div>
                    <div className="mt-0.5 truncate text-xs text-mute">{Date.parse(i.kickoff) <= Date.now() ? <><span className="font-semibold text-live">Na żywo</span> {i.home} – {i.away}</> : <>{i.home} – {i.away} · {dayLabel(i.kickoff)} {fmtTime(i.kickoff)}</>}</div>
                  </div>
                  <div className="flex flex-none items-center gap-1">
                    {i.changed === "up" ? <ArrowUp size={14} className="text-win" /> : i.changed === "down" ? <ArrowDown size={14} className="text-loss" /> : null}
                    <span className="num text-lg font-semibold leading-none">{i.changed === "gone" ? "–" : fmtOdds(i.odds)}</span>
                    <button onClick={() => slip.remove(i.key)} className="rounded p-1 text-mute hover:text-ink" aria-label="Usuń typ"><X size={15} /></button>
                  </div>
                </div>
                {i.changed === "gone" ? <div className="mt-1 text-xs text-loss">Typ niedostępny u bukmachera – usuń go.</div> : null}
              </li>
            ))}
          </ul>
          {/* perforacja jak na papierowym kuponie */}
          <div className="relative h-0 border-t border-dashed border-line" aria-hidden>
            <span className="absolute -left-2 -top-2 h-4 w-4 rounded-full bg-ground" />
            <span className="absolute -right-2 -top-2 h-4 w-4 rounded-full bg-ground" />
          </div>
          <div className="space-y-3 bg-panel2/40 px-4 py-4">
            <div>
              <label htmlFor="stake" className="label">Stawka (monety)</label>
              <input id="stake" inputMode="decimal" className="input num" value={slip.stake} onChange={(e) => slip.setStake(e.target.value)} />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[10, 50, 100, 500, 1000].map((v) => (
                  <button key={v} onClick={() => slip.setStake(String(v))} className="chip">{v}</button>
                ))}
                {balance ? <button onClick={() => slip.setStake(String(balance))} className="chip">Max</button> : null}
              </div>
            </div>
            <div className="space-y-1 text-sm">
              <div className="flex justify-between text-mute"><span>Kurs łączny</span><span className="num text-xl font-semibold leading-none text-ink">{total ? fmtOdds(total) : "…"}</span></div>
              {settings.stakeTax > 0 ? (
                <>
                  <div className="flex justify-between text-xs text-mute"><span>Podatek od gier ({Math.round(settings.stakeTax * 100)}%)</span><span className="num">−{fmtMoney(tax.stakeTaxAmount)}</span></div>
                  <div className="flex justify-between text-xs text-mute"><span>Stawka w grze</span><span className="num">{fmtMoney(tax.net)}</span></div>
                </>
              ) : null}
              {tax.winTax > 0 ? (
                <>
                  <div className="flex justify-between text-xs text-mute"><span>Wygrana brutto</span><span className="num">{fmtMoney(tax.gross)}</span></div>
                  <div className="flex justify-between text-xs text-mute"><span>Podatek od wygranej ({Math.round(settings.winTaxRate * 100)}%, &gt; {fmtMoney(settings.winTaxThreshold)})</span><span className="num">−{fmtMoney(tax.winTax)}</span></div>
                </>
              ) : null}
              <div className="flex justify-between text-mute"><span>Możliwa wygrana</span><span className="num text-2xl font-bold leading-none text-accent">{total ? fmtMoney(tax.payout) : "…"}</span></div>
              <div className="flex justify-between text-xs text-mute"><span>Zysk netto</span><span className="num">{total ? fmtMoney(tax.payout - stake) : "…"}</span></div>
            </div>
            {tooMuch ? <div className="text-xs text-loss">Stawka większa niż saldo ({fmtMoney(balance ?? 0)}).</div> : null}
            {slip.pendingChanges ? <div className="rounded-lg bg-warn/10 px-3 py-2 text-xs text-warn">Kursy się zmieniły. Sprawdź nowe wartości i potwierdź jeszcze raz.</div> : null}
            <button className="btn-primary w-full" disabled={slip.placing || !stake || tooMuch || !total || slip.quoting} onClick={slip.place}>
              {slip.placing ? (live ? "Mecz trwa, sprawdzam kilka sekund…" : "Sprawdzam kursy…") : slip.pendingChanges ? "Akceptuję nowe kursy – postaw" : `Postaw ${fmtMoney(stake)}`}
            </button>
            <p className="text-[11px] leading-snug text-mute">Kursy są sprawdzane u źródła w chwili postawienia. Wirtualne monety, bez prawdziwych pieniędzy.</p>
          </div>
        </>
      )}
    </section>
  );
}
