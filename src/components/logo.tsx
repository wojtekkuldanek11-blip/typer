import { BRAND } from "@/lib/brand";

/* eslint-disable @next/next/no-img-element */

/** Logo: tarcza ze strzałką i napis. Poziomo w menu, pionowo na ekranie logowania. */
export function Logo({ size = 44, stacked }: { size?: number; stacked?: boolean }) {
  return (
    <span className={`logo flex items-center ${stacked ? "flex-col gap-3" : "gap-2"}`}>
      <img src="/brand/mark.png" alt="" width={size} height={Math.round(size * 0.846)} className="logo-mark flex-none" />
      <span className="logo-word"><img src="/brand/word.png" alt={BRAND} width={Math.round(size * (stacked ? 1.5 : 2.35))} height={Math.round(size * (stacked ? 1.5 : 2.35) * 0.177)} /></span>
    </span>
  );
}
