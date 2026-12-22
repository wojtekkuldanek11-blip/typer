import "server-only";
import webpush from "web-push";
import { supabaseAdmin } from "./supabase/admin";
import { sanitizeSettings, type NotifyKind } from "./settings";

/* eslint-disable @typescript-eslint/no-explicit-any */
const db = () => supabaseAdmin() as any;

type Vapid = { publicKey: string; privateKey: string };
let vapid: Vapid | null = null;

/** Klucze powiadomień: serwer tworzy je raz i trzyma w bazie (tabela niedostępna z przeglądarki). */
export async function vapidKeys(): Promise<Vapid> {
  if (vapid) return vapid;
  const read = async () => (await db().from("app_secrets").select("value").eq("key", "vapid").maybeSingle()) as { data: { value: Vapid } | null; error: any };
  let { data, error } = await read();
  if (error) throw new Error("Powiadomienia nie są jeszcze włączone w bazie. Uruchom plik nowosci.sql w Supabase.");
  if (!data) {
    await db().from("app_secrets").upsert({ key: "vapid", value: webpush.generateVAPIDKeys() }, { onConflict: "key", ignoreDuplicates: true });
    ({ data, error } = await read());
  }
  if (error || !data) throw new Error("Nie udało się przygotować kluczy powiadomień.");
  vapid = data.value;
  return vapid;
}

/** Adres subskrypcji podaje przeglądarka, więc wysyłamy tylko do znanych usług powiadomień. */
export function isPushEndpoint(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && !u.port && /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/.test(u.hostname);
  } catch {
    return false;
  }
}

export type PushMessage = { title: string; body: string; url: string; tag?: string };

/** Wysyła powiadomienie na wszystkie urządzenia podanych osób (z poszanowaniem ich ustawień). */
export async function notify(userIds: string[], kind: NotifyKind | "test", msg: PushMessage): Promise<number> {
  const ids = [...new Set(userIds)];
  if (!ids.length) return 0;
  const { data: subs, error } = await db().from("push_subscriptions").select("endpoint, user_id, p256dh, auth").in("user_id", ids);
  if (error || !subs?.length) return 0;
  let allowed = new Set(ids);
  if (kind !== "test") {
    const { data: profs } = await db().from("profiles").select("id, settings").in("id", ids);
    allowed = new Set((profs ?? []).filter((p: any) => sanitizeSettings(p.settings).notify[kind]).map((p: any) => p.id));
  }
  const keys = await vapidKeys();
  const base = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const opts = { TTL: 3600, urgency: "high" as const, timeout: 8000, vapidDetails: { subject: base ? `https://${base}` : "mailto:powiadomienia@example.com", ...keys } };
  const sent = await Promise.all(
    subs.filter((s: any) => allowed.has(s.user_id)).map(async (s: any) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(msg), opts);
        return 1;
      } catch (err: any) {
        if (err?.statusCode === 404 || err?.statusCode === 410) await db().from("push_subscriptions").delete().eq("endpoint", s.endpoint);
        else console.error("push", err?.statusCode ?? err?.message);
        return 0;
      }
    }),
  );
  return sent.reduce((a: number, x: number) => a + x, 0);
}
