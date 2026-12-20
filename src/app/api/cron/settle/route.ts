import { NextResponse } from "next/server";
import { settlePending } from "@/lib/settle";

export const dynamic = "force-dynamic";

/** Rozliczanie bez otwartej aplikacji: zewnętrzny harmonogram woła ten adres z nagłówkiem Authorization: Bearer CRON_SECRET. */
async function handle(req: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  if (!secret || secret.length < 16 || auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Brak dostępu" }, { status: 401 });
  }
  const report = await settlePending();
  return NextResponse.json(report);
}

export const GET = handle;
export const POST = handle;
