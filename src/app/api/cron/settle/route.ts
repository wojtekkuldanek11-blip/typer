import { NextResponse } from "next/server";
import { finishClosedLegs, settlePending } from "@/lib/settle";
import { settlePlay } from "@/lib/play";
import { finishAllExpired } from "@/lib/groups";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { notifyTick } from "@/lib/notify";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Rozliczanie bez otwartej aplikacji: zewnętrzny harmonogram woła ten adres z nagłówkiem Authorization: Bearer CRON_SECRET. */
async function handle(req: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  if (!secret || secret.length < 16 || auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Brak dostępu" }, { status: 401 });
  }
  // ślad ostatniego uruchomienia – widać go w Ustawieniach
  await supabaseAdmin().from("app_secrets").upsert({ key: "cron_last", value: { at: new Date().toISOString() } } as never, { onConflict: "key" });
  await notifyTick().catch(() => null);
  const report = await settlePending();
  await Promise.allSettled([finishClosedLegs(), settlePlay()]);
  const challengesFinished = await finishAllExpired().catch(() => 0);
  return NextResponse.json({ ...report, challengesFinished });
}

export const GET = handle;
export const POST = handle;
