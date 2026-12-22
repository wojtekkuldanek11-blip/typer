import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/api";
import { oddsApiEnabled, oddsApiMeta } from "@/lib/oddsapi";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const meta = await oddsApiMeta().catch(() => null);
  let lastRun: string | null = null;
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const { data } = await supabaseAdmin().from("app_secrets").select("value").eq("key", "cron_last").maybeSingle<{ value: { at: string } }>();
    lastRun = data?.value?.at ?? null;
  }
  return NextResponse.json({
    oddsApi: { enabled: oddsApiEnabled(), ...meta, cacheMinutes: Number(process.env.ODDS_API_CACHE_MINUTES) || 360 },
    cron: { configured: (process.env.CRON_SECRET ?? "").length >= 16, lastRun },
    serviceRole: !!process.env.SUPABASE_SERVICE_ROLE_KEY,
  });
}
