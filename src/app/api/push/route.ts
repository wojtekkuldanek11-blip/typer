import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/api";
import { isPushEndpoint, notify, vapidKeys } from "@/lib/push";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/** Klucz publiczny do włączenia powiadomień. */
export async function GET() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  try {
    return NextResponse.json({ publicKey: (await vapidKeys()).publicKey });
  } catch (err) {
    return jsonError(503, (err as Error).message);
  }
}

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("subscribe"), endpoint: z.string().max(1000).refine(isPushEndpoint, "Nieznana usługa powiadomień"), p256dh: z.string().min(20).max(200), auth: z.string().min(8).max(100) }),
  z.object({ action: z.literal("unsubscribe"), endpoint: z.string().max(1000) }),
  z.object({ action: z.literal("test") }),
]);

export async function POST(req: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, parsed.error.issues[0]?.message ?? "Nieprawidłowe dane");
  const b = parsed.data;
  const db = supabaseAdmin();
  if (b.action === "subscribe") {
    const { error } = await db.from("push_subscriptions").upsert({ endpoint: b.endpoint, user_id: auth.user.id, p256dh: b.p256dh, auth: b.auth } as never, { onConflict: "endpoint" });
    if (error) return jsonError(400, error.message);
    return NextResponse.json({ ok: true });
  }
  if (b.action === "unsubscribe") {
    await db.from("push_subscriptions").delete().eq("endpoint", b.endpoint).eq("user_id", auth.user.id);
    return NextResponse.json({ ok: true });
  }
  try {
    const sent = await notify([auth.user.id], "test", { title: "Powiadomienia działają", body: "Tak będą wyglądać gole, wygrane kupony i kupony znajomych.", url: "/ustawienia", tag: "test" });
    return sent ? NextResponse.json({ ok: true, sent }) : jsonError(400, "Nie udało się wysłać. Wyłącz i włącz powiadomienia jeszcze raz.");
  } catch (err) {
    return jsonError(503, (err as Error).message);
  }
}
