"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Download, Share2, X } from "lucide-react";
import { useApp } from "./providers";

/* eslint-disable @next/next/no-img-element */

/** Podgląd kuponu jako obrazka. Plik pobieramy z góry, bo telefon pozwala udostępnić tylko zaraz po dotknięciu. */
export function ShareBet({ betId, onClose }: { betId: string; onClose: () => void }) {
  const { toast } = useApp();
  const [img, setImg] = useState<{ file: File; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true, url = "";
    fetch(`/api/bets/${betId}/image`, { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? `HTTP ${r.status}`);
        const blob = await r.blob();
        if (!alive) return;
        url = URL.createObjectURL(blob);
        setImg({ file: new File([blob], "kupon.png", { type: "image/png" }), url });
      })
      .catch((e) => alive && setError((e as Error).message));
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    box.current?.focus();
    return () => { alive = false; if (url) URL.revokeObjectURL(url); window.removeEventListener("keydown", key); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [betId]);

  const canShare = !!img && typeof navigator.canShare === "function" && navigator.canShare({ files: [img.file] });
  const share = async () => {
    try { await navigator.share({ files: [img!.file] }); onClose(); }
    catch (e) { if ((e as Error).name !== "AbortError") toast("Telefon nie pozwolił udostępnić. Zapisz obrazek i wyślij go z galerii.", "err"); }
  };

  return createPortal(
    <div className="fixed inset-0 z-[70] grid place-items-center p-4" role="dialog" aria-modal="true" aria-label="Udostępnij kupon">
      <button className="absolute inset-0 animate-fadeIn cursor-default bg-black/75 backdrop-blur-sm" onClick={onClose} aria-label="Zamknij" />
      <div ref={box} tabIndex={-1} className="relative flex max-h-[92dvh] w-full max-w-md animate-rise flex-col overflow-hidden rounded-2xl border border-line bg-panel outline-none">
        <header className="flex items-center justify-between px-4 py-3">
          <h2 className="section-title">Kupon jako obrazek</h2>
          <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-lg text-mute hover:bg-panel2 hover:text-ink" aria-label="Zamknij"><X size={18} /></button>
        </header>
        <div className="min-h-[220px] flex-1 overflow-y-auto px-4">
          {img ? <img src={img.url} alt="Podgląd kuponu" className="w-full animate-fadeIn rounded-xl border border-line" /> :
            error ? <p className="rounded-lg bg-loss/10 p-4 text-sm text-loss">{error}</p> : <div className="skeleton h-72" />}
        </div>
        <footer className="flex gap-2 p-4">
          {canShare ? <button onClick={share} className="btn-primary flex-1"><Share2 size={16} /> Wyślij</button> : null}
          <a href={img?.url} download="kupon.png" className={`${canShare ? "btn-ghost" : "btn-primary flex-1"} ${img ? "" : "pointer-events-none opacity-40"}`}><Download size={16} /> Zapisz</a>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
