"use client";
import { useEffect, useRef } from "react";

/** Krótkie konfetti po wygranym kuponie. */
export function Confetti({ run }: { run: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current, g = c?.getContext("2d");
    if (!run || !c || !g || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const w = (c.width = window.innerWidth), h = (c.height = window.innerHeight);
    const col = ["#76e11f", "#a9ff58", "#edf1f5", "#f5b83d"];
    const p = Array.from({ length: 130 }, (_, i) => ({ x: i % 2 ? 0 : w, y: h * 0.75, vx: (i % 2 ? 1 : -1) * (4 + Math.random() * 11) * Math.min(1, w / 900 + 0.35), vy: -9 - Math.random() * 13, r: Math.random() * 6, s: 5 + Math.random() * 6, c: col[i % 4] }));
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = (t - t0) / 2800;
      g.clearRect(0, 0, w, h);
      if (k >= 1) return;
      g.globalAlpha = Math.min(1, (1 - k) * 2.5);
      for (const q of p) {
        q.vy += 0.38; q.vx *= 0.985; q.x += q.vx; q.y += q.vy; q.r += 0.16;
        g.save(); g.translate(q.x, q.y); g.rotate(q.r); g.fillStyle = q.c; g.fillRect(-q.s / 2, -q.s / 4, q.s, q.s / 2); g.restore();
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); g.clearRect(0, 0, w, h); };
  }, [run]);
  return <canvas ref={ref} className="pointer-events-none fixed inset-0 z-[65]" aria-hidden />;
}
