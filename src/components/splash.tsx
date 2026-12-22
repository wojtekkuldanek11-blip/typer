"use client";
import { useState } from "react";
import { BRAND } from "@/lib/brand";

/* eslint-disable @next/next/no-img-element */

/**
 * Animacja przy włączaniu aplikacji (raz na uruchomienie, ok. 2,6 s, dotknięcie pomija).
 * Cała logika jest w CSS, więc ekran zniknie nawet wtedy, gdy skrypt się nie wczyta.
 */
export function Splash() {
  const [skip, setSkip] = useState(false);
  if (skip) return null;
  return (
    <div className="splash" onClick={() => setSkip(true)} aria-hidden>
      <div className="splash-bg" />
      <div className="splash-beam" /><div className="splash-beam splash-beam-r" />
      <div className="splash-logo">
        <div className="splash-ring" />
        <div className="splash-mark">
          <img src="/brand/shield.png" alt="" className="splash-shield" />
          <img src="/brand/arrow.png" alt="" className="splash-arrow" />
          <span className="splash-tip" />
        </div>
        <div className="splash-word">
          <img src="/brand/word.png" alt={BRAND} className="splash-kul" />
          <img src="/brand/word.png" alt="" className="splash-bet" />
          <span className="splash-sheen" />
        </div>
      </div>
    </div>
  );
}

/** Wykonuje się przed pierwszym rysowaniem: przy odświeżeniu strony animacji już nie ma. */
export const SPLASH_SCRIPT = "try{if(sessionStorage.getItem('kb'))document.documentElement.classList.add('no-splash');else sessionStorage.setItem('kb','1')}catch(e){}";
