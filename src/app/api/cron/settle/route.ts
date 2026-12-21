import { NextResponse } from "next/server";
import { settlePending } from "@/lib/settle";
import { finishAllExpired } from "@/lib/groups";

export const dynamic = "force-dynamic";

/** Rozliczanie bez otwartej aplikacji: zewnętrzny harmonogram woła ten adres z nagłówkiem Authorization: Bearer CRON_SECRET. */
async function handle(req: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  if (!secret || secret.length < 16 || auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Brak dostępu" }, { status: 401 });
  }
  const report = await settlePending();
  const challengesFinished = await finishAllExpired().catch(() => 0);
  return NextResponse.json({ ...report, challengesFinished });
}

export const GET = handle;
export const POST = handle;
