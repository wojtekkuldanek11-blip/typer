"use client";
import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Bookmark, FolderOpen, NotebookPen, Ticket, Trash2, X } from "lucide-react";
import { useApp, useSlip, type SlipItem } from "./providers";
import { combinations, systemWorst } from "@/lib/play-logic";
import { supabaseBrowser } from "@/lib/supabase/client";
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
              {slip.system ? `System ${slip.system} z ${slip.items.length}` : slip.items.length > 1 ? `${sameGame ? "Kreator / AKO" : "AKO"} · ${slip.items.length}` : "Pojedynczy"}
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
          <SavedSlips />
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
            {slip.canSystem ? <SystemPick /> : null}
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
              <div className="flex justify-between text-mute"><span>{slip.system ? "Średni kurs kombinacji" : "Kurs łączny"}</span><span className="num text-xl font-semibold leading-none text-ink">{total ? fmtOdds(total) : "…"}</span></div>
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
              <div className="flex justify-between text-mute"><span>{slip.system ? "Gdy wejdą wszystkie" : "Możliwa wygrana"}</span><span className="num text-2xl font-bold leading-none text-accent">{total ? fmtMoney(tax.payout) : "…"}</span></div>
              <div className="flex justify-between text-xs text-mute"><span>Zysk netto</span><span className="num">{total ? fmtMoney(tax.payout - stake) : "…"}</span></div>
            </div>
            {slip.system && total ? <p className="rounded-xl bg-accent/[0.07] px-3 py-2 text-xs text-ink/90">Gdy wejdą tylko {slip.system} typy: od <b className="num text-sm">{fmtMoney(taxBreakdown(stake, systemWorst(slip.items.map((i) => i.odds), slip.system), settings).payout)}</b>. Stawka dzieli się na {combinations(slip.items.length, slip.system)} kombinacji.</p> : null}
            <NoteField />
            {tooMuch ? <div className="text-xs text-loss">Stawka większa niż saldo ({fmtMoney(balance ?? 0)}).</div> : null}
            {slip.pendingChanges ? <div className="rounded-lg bg-warn/10 px-3 py-2 text-xs text-warn">Kursy się zmieniły. Sprawdź nowe wartości i potwierdź jeszcze raz.</div> : null}
            <button className="btn-primary w-full" disabled={slip.placing || !stake || tooMuch || !total || slip.quoting} onClick={slip.place}>
              {slip.placing ? (live ? "Mecz trwa, sprawdzam kilka sekund…" : "Sprawdzam kursy…") : slip.pendingChanges ? "Akceptuję nowe kursy – postaw" : `Postaw ${fmtMoney(stake)}`}
            </button>
            <SaveSlip />
            <p className="text-[11px] leading-snug text-mute">Kursy są sprawdzane u źródła w chwili postawienia. Wirtualne monety, bez prawdziwych pieniędzy.</p>
          </div>
        </>
      )}
    </section>
  );
}

/** Zwykły kupon albo system, w którym jeden lub więcej typów może nie wejść. */
function SystemPick() {
  const slip = useSlip();
  const n = slip.items.length;
  return (
    <div>
      <span className="label">Ile typów musi wejść</span>
      <div className="no-bar flex gap-1.5 overflow-x-auto">
        <button className={`chip ${!slip.system ? "chip-on" : ""}`} onClick={() => slip.setSystem(null)}>Wszystkie</button>
        {Array.from({ length: n - 2 }, (_, i) => n - 1 - i).map((k) => <button key={k} className={`chip ${slip.system === k ? "chip-on" : ""}`} onClick={() => slip.setSystem(k)}>{k} z {n}</button>)}
      </div>
    </div>
  );
}

function NoteField() {
  const { note, setNote } = useSlip();
  const [open, setOpen] = useState(!!note);
  if (!open) return <button className="flex items-center gap-2 text-xs font-semibold text-mute hover:text-ink" onClick={() => setOpen(true)}><NotebookPen size={14} /> Dodaj notatkę, dlaczego tak grasz</button>;
  return (
    <div>
      <label htmlFor="slip-note" className="label">Notatka (widzi ją też Twoja grupa)</label>
      <textarea id="slip-note" className="field min-h-[60px] resize-none py-2 text-[16px] sm:text-sm" maxLength={280} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Np. rywal gra bez trzech obrońców" />
    </div>
  );
}

type Saved = { id: string; name: string; items: SlipItem[]; stake: string | null; created_at: string };

function SaveSlip() {
  const slip = useSlip();
  const { toast } = useApp();
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const name = slip.items.length === 1 ? slip.items[0].pick_label : `${slip.items[0].pick_label} i ${slip.items.length - 1} więcej`;
    const { error } = await supabaseBrowser().from("saved_slips").insert({ name: name.slice(0, 60), items: slip.items, stake: slip.stake });
    setBusy(false);
    if (error) return toast(/saved_slips/.test(error.message) ? "Uruchom plik baza.sql w Supabase, żeby zapisywać kupony" : error.message, "err");
    toast("Kupon zapisany na później", "ok");
    slip.clear();
  };
  return <button className="btn-ghost w-full" disabled={busy} onClick={save}><Bookmark size={16} /> Zapisz na później</button>;
}

/** Zapisane kupony, widoczne przy pustym kuponie. */
function SavedSlips() {
  const slip = useSlip();
  const { toast, userId } = useApp();
  const [list, setList] = useState<Saved[]>([]);
  useEffect(() => {
    if (!userId) return;
    supabaseBrowser().from("saved_slips").select("*").order("created_at", { ascending: false }).limit(20).then(({ data }: { data: Saved[] | null }) => setList(data ?? []));
  }, [userId]);
  const drop = async (id: string) => {
    setList((l) => l.filter((x) => x.id !== id));
    await supabaseBrowser().from("saved_slips").delete().eq("id", id);
  };
  if (!list.length) return null;
  return (
    <div className="mt-5 border-t border-line pt-4 text-left">
      <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold text-mute"><FolderOpen size={14} /> Zapisane kupony</h3>
      <ul className="space-y-1.5">
        {list.map((s) => {
          const left = s.items.filter((i) => Date.parse(i.kickoff) > Date.now()).length;
          return (
            <li key={s.id} className="flex items-center gap-1 rounded-xl bg-panel2/70">
              <button disabled={!left} className="min-w-0 flex-1 px-3 py-2.5 text-left disabled:opacity-50" onClick={() => { const gone = slip.load(s.items, s.stake); drop(s.id); if (gone) toast(`Pominięto typy z meczów, które już się zaczęły: ${gone}`, "info"); }}>
                <span className="block truncate text-sm font-bold">{s.name}</span>
                <span className="block text-xs text-mute">{left ? `aktualnych typów: ${left} z ${s.items.length}` : "mecze już się zaczęły"}</span>
              </button>
              <button className="grid h-10 w-10 flex-none place-items-center text-mute hover:text-loss" aria-label={`Usuń zapisany kupon: ${s.name}`} onClick={() => drop(s.id)}><Trash2 size={15} /></button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
