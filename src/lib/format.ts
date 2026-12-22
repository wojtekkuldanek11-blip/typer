const money = new Intl.NumberFormat("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money0 = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 0 });

export const fmtMoney = (v: number | string | null | undefined) => money.format(Number(v ?? 0));
export const fmtMoney0 = (v: number | string | null | undefined) => money0.format(Number(v ?? 0));
export const fmtOdds = (v: number | string | null | undefined) => (v === null || v === undefined ? "–" : Number(v).toFixed(2));
export const fmtSigned = (v: number) => (v > 0 ? "+" : v < 0 ? "−" : "") + money.format(Math.abs(v));

export function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" });
}
export function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("pl-PL", { day: "2-digit", month: "2-digit" });
}
export function fmtDateTime(iso: string) {
  return new Date(iso).toLocaleString("pl-PL", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}
export function dayLabel(iso: string) {
  const d = new Date(iso);
  const key = (x: Date) => x.toLocaleDateString("sv-SE");
  const today = new Date();
  const tomorrow = new Date(Date.now() + 86400_000);
  const yesterday = new Date(Date.now() - 86400_000);
  if (key(d) === key(today)) return "Dziś";
  if (key(d) === key(tomorrow)) return "Jutro";
  if (key(d) === key(yesterday)) return "Wczoraj";
  return d.toLocaleDateString("pl-PL", { weekday: "long", day: "numeric", month: "long" });
}
export function ago(iso: string | null) {
  if (!iso) return "–";
  const s = Math.round((Date.now() - Date.parse(iso)) / 1000);
  if (s < 5) return "przed chwilą";
  if (s < 60) return `${s} s temu`;
  if (s < 3600) return `${Math.floor(s / 60)} min temu`;
  return fmtDateTime(iso);
}

/** 1 kupon, 2 kupony, 5 kuponów */
export const plural = (n: number, one: string, few: string, many: string) => (n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many);
export const fmtPct = (v: number, d = 1) => `${(v * 100).toFixed(d).replace(".", ",").replace("-", "−")}%`;

export const STATUS_PL: Record<string, string> = {
  pending: "Oczekujący",
  won: "Wygrany",
  lost: "Przegrany",
  void: "Zwrot",
  cancelled: "Anulowany",
  cashed: "Wykupiony",
};
