import { after, NextResponse } from "next/server";
import { requireUser } from "@/lib/api";
import { finishClosedLegs, settlePending } from "@/lib/settle";
import { settlePlay } from "@/lib/play";
import { notifyTick } from "@/lib/notify";

const last = new Map<string, number>();

/** Rozliczenie kuponów zalogowanego użytkownika (wołane przez aplikację co kilkadziesiąt sekund). */
export async function POST() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const prev = last.get(auth.user.id) ?? 0;
  if (Date.now() - prev < 30_000) return NextResponse.json({ skipped: true });
  last.set(auth.user.id, Date.now());
  after(() => Promise.allSettled([notifyTick(), finishClosedLegs(), settlePlay()]));
  const report = await settlePending({ userId: auth.user.id });
  return NextResponse.json(report);
}
