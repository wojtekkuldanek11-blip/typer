import { NextResponse } from "next/server";
import { requireUser, jsonError } from "@/lib/api";
import { PlaceBetSchema, priceSlip } from "@/lib/bets";

/** Wycena kuponu (bez stawiania) – kurs łączny z korelacją dla typów z jednego meczu. */
export async function POST(req: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const parsed = PlaceBetSchema.pick({ selections: true, acceptChanges: true }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Nieprawidłowy kupon");
  try {
    const res = await priceSlip({ ...parsed.data, acceptChanges: true }, auth.settings);
    if (!res.ok) return jsonError(res.status, res.error, { changed: res.changed });
    return NextResponse.json({
      total: res.total,
      plain: res.plain,
      groups: res.groups,
      changed: res.changed,
      legs: res.rows.map((r) => ({ event_id: r.event_id, market_key: r.market_key, pick: r.pick, book_odds: r.book_odds, odds: r.odds })),
    });
  } catch (err) {
    return jsonError(502, `Nie udało się wycenić kuponu: ${(err as Error).message}`);
  }
}
