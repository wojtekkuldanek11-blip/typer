"use client";
/** Krótkie dźwięki tworzone w przeglądarce, bez żadnych plików. Działają dopiero po pierwszym dotknięciu strony (wymóg przeglądarek). */
let ctx: AudioContext | null = null;
export function unlockSound() {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") ctx.resume();
  } catch { /* przeglądarka bez dźwięku */ }
}
function tone(freq: number, at: number, len: number, type: OscillatorType, vol: number) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + len + 0.05);
}
export function playSound(kind: "goal" | "win") {
  if (!ctx || ctx.state !== "running") return;
  if (kind === "goal") for (const [i, f] of [392, 392, 523].entries()) { tone(f, i * 0.13, i === 2 ? 0.55 : 0.12, "sawtooth", 0.06); tone(f / 2, i * 0.13, i === 2 ? 0.55 : 0.12, "square", 0.03); }
  else [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.1, i === 3 ? 0.7 : 0.18, "triangle", 0.12));
}
