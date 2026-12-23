"use client";
import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { useApp } from "./providers";
import { postJson } from "@/lib/hooks";
import type { NotifyKind, UserSettings } from "@/lib/settings";

type State = "loading" | "unsupported" | "ios-install" | "denied" | "off" | "on";
const KINDS: [NotifyKind, string, string][] = [
  ["goals", "Gole", "gdy padnie gol w meczu z Twojego kuponu"],
  ["results", "Wyniki kuponów", "gdy kupon wygra, przegra albo dostaniesz zwrot"],
  ["favorites", "Ulubione drużyny", "początek meczu, gole i wynik końcowy"],
  ["friends", "Znajomi i czat", "nowe kupony w grupie, wiadomości i komentarze"],
  ["challenges", "Zabawy w grupie", "pojedynki, typer, wspólne kupony i wyzwania"],
];

const keyBytes = (s: string) => Uint8Array.from(atob((s + "=".repeat((4 - (s.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const b64 = (b: ArrayBuffer | null) => btoa(String.fromCharCode(...new Uint8Array(b ?? new ArrayBuffer(0)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export function PushSettings({ s, setS }: { s: UserSettings; setS: (f: (x: UserSettings) => UserSettings) => void }) {
  const { toast } = useApp();
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const installed = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return setState(ios && !installed ? "ios-install" : "unsupported");
    if (Notification.permission === "denied") return setState("denied");
    navigator.serviceWorker.getRegistration().then((r) => r?.pushManager.getSubscription()).then((sub) => setState(sub && Notification.permission === "granted" ? "on" : "off")).catch(() => setState("off"));
  }, []);

  const enable = async () => {
    setBusy(true);
    try {
      const perm = await Notification.requestPermission(); // musi być od razu po kliknięciu
      if (perm !== "granted") { setState(perm === "denied" ? "denied" : "off"); return; }
      const res = await fetch("/api/push", { cache: "no-store" });
      const { publicKey, error } = await res.json();
      if (!res.ok) throw new Error(error);
      await navigator.serviceWorker.register("/sw.js");
      const reg = await navigator.serviceWorker.ready;
      await (await reg.pushManager.getSubscription())?.unsubscribe();
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
      const r = await postJson("/api/push", { action: "subscribe", endpoint: sub.endpoint, p256dh: b64(sub.getKey("p256dh")), auth: b64(sub.getKey("auth")) });
      if (!r.ok) { await sub.unsubscribe(); throw new Error(r.data.error); }
      setState("on");
      toast("Powiadomienia włączone na tym urządzeniu", "ok");
      await postJson("/api/push", { action: "test" });
    } catch (e) {
      toast(`Nie udało się włączyć: ${(e as Error).message}`, "err");
    } finally { setBusy(false); }
  };
  const disable = async () => {
    setBusy(true);
    const sub = await navigator.serviceWorker.getRegistration().then((r) => r?.pushManager.getSubscription()).catch(() => null);
    if (sub) { await postJson("/api/push", { action: "unsubscribe", endpoint: sub.endpoint }); await sub.unsubscribe().catch(() => {}); }
    setBusy(false);
    setState("off");
    toast("Powiadomienia wyłączone na tym urządzeniu", "info");
  };
  const test = async () => {
    const r = await postJson("/api/push", { action: "test" });
    toast(r.ok ? "Wysłano. Powiadomienie pojawi się za chwilę." : r.data.error ?? "Nie udało się", r.ok ? "ok" : "err");
  };

  const info: Partial<Record<State, string>> = {
    "ios-install": "Na iPhonie najpierw dodaj aplikację do ekranu głównego: Safari, przycisk Udostępnij, „Do ekranu początkowego”. Potem otwórz ją z ikonki i wróć tutaj.",
    unsupported: "Ta przeglądarka nie obsługuje powiadomień. Na Androidzie użyj Chrome.",
    denied: "Powiadomienia są zablokowane w przeglądarce. Odblokuj je w ustawieniach tej strony (kłódka przy adresie) i odśwież.",
  };

  return (
    <section className="card card-pad" id="powiadomienia">
      <div className="flex items-start gap-3">
        <span className={`grid h-10 w-10 flex-none place-items-center rounded-xl ${state === "on" ? "bg-accent text-accent-ink" : "bg-panel2 text-mute"}`}><BellRing size={19} /></span>
        <div className="min-w-0 flex-1">
          <h2 className="section-title">Powiadomienia na telefon</h2>
          <p className="mt-0.5 text-xs text-mute">{state === "on" ? "Włączone na tym urządzeniu." : info[state] ?? "Włącz je osobno na każdym telefonie lub komputerze."}</p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {state === "off" ? <button className="btn-primary" disabled={busy} onClick={enable}>{busy ? "Włączam…" : "Włącz powiadomienia"}</button> : null}
        {state === "on" ? <><button className="btn-ghost" onClick={test}>Wyślij próbne</button><button className="btn-ghost" disabled={busy} onClick={disable}>Wyłącz</button></> : null}
      </div>
      <ul className="mt-4 divide-y divide-line border-t border-line">
        {KINDS.map(([k, label, hint]) => (
          <li key={k}>
            <label className="flex min-h-[52px] cursor-pointer items-center gap-3 py-2">
              <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{label}</span><span className="block text-xs text-mute">{hint}</span></span>
              <input type="checkbox" role="switch" className="switch" checked={s.notify[k]} onChange={(e) => { const v = e.target.checked; setS((x) => ({ ...x, notify: { ...x.notify, [k]: v } })); }} />
            </label>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[11px] text-mute">Po zmianie przełączników kliknij „Zapisz zmiany” na górze.</p>
    </section>
  );
}
