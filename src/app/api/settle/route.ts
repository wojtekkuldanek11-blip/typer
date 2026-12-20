import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api";
import { settlePending } from "@/lib/settle";

const last = new Map<string, number>();

/** Rozliczenie kuponów zalogowanego użytkownika (wołane przez aplikację co kilkadziesiąt sekund). */
export async function POST() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const prev = last.get(auth.user.id) ?? 0;
  if (Date.now() - prev < 30_000) return NextResponse.json({ skipped: true });
  last.set(auth.user.id, Date.now());
  const report = await settlePending({ userId: auth.user.id });
  return NextResponse.json(report);
}
