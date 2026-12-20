/** Kurs amerykański (np. "+150", -120, "EVEN") -> dziesiętny. "OFF" i braki -> null. */
export function americanToDecimal(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const s = String(v).trim().toUpperCase();
  if (s === "EVEN" || s === "EV") return 2;
  const a = Number(s.replace("+", ""));
  if (!Number.isFinite(a) || Math.abs(a) < 100) return null;
  const d = a > 0 ? 1 + a / 100 : 1 + 100 / -a;
  return Math.round(d * 100) / 100;
}

/** ESPN grupuje mecze według dnia czasu wschodnioamerykańskiego (≈ UTC-5). */
export function dayKeyFromIso(iso: string): string {
  const t = Date.parse(iso);
  return new Date(t - 5 * 3600_000).toISOString().slice(0, 10).replace(/-/g, "");
}

function toUtcDate(s: string): Date {
  const c = s.replace(/-/g, "");
  return new Date(Date.UTC(+c.slice(0, 4), +c.slice(4, 6) - 1, +c.slice(6, 8)));
}

/** Lista kluczy YYYYMMDD od start do end włącznie (maks. cap+1 dni). */
export function daysBetween(start: string, end: string, cap = 31): string[] {
  const out: string[] = [];
  const d = toUtcDate(start);
  const e = toUtcDate(end).getTime();
  while (d.getTime() <= e && out.length <= cap) {
    out.push(d.toISOString().slice(0, 10).replace(/-/g, ""));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

export function dayRange(fromOffset: number, toOffset: number, now = Date.now()): string[] {
  const out: string[] = [];
  for (let i = fromOffset; i <= toOffset; i++) out.push(dayKeyFromIso(new Date(now + i * 86400_000).toISOString()));
  return [...new Set(out)];
}

/** "90'+3'" -> 90, "105'" -> 105, "45'+1'" -> 45 */
export function minuteBase(minute: string): number {
  const m = String(minute).match(/^(\d+)/);
  return m ? Number(m[1]) : 0;
}

export function round2(x: number): number {
  return Math.round(x * 100) / 100;
}

/** Nazwy drużyn do porównań między źródłami (bez polskich znaków, skrótów klubowych). */
const STOP = new Set(["fc", "cf", "sc", "ks", "afc", "ac", "fk", "sk", "club", "de", "the", "cd", "ssc", "as", "rc", "ud", "sd", "sv", "vfb", "vfl", "tsg", "bk", "if", "us", "1"]);

export function teamTokens(name: string): string[] {
  return name
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/ł/g, "l").replace(/Ł/g, "L")
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter((t) => t && !STOP.has(t));
}

export function teamSimilarity(a: string, b: string): number {
  const ta = teamTokens(a), tb = teamTokens(b);
  if (!ta.length || !tb.length) return 0;
  let hit = 0;
  for (const x of ta) {
    if (tb.some((y) => y === x || (x.length >= 4 && y.length >= 4 && (y.startsWith(x.slice(0, 5)) || x.startsWith(y.slice(0, 5)))))) hit++;
  }
  return hit / Math.min(ta.length, tb.length);
}
