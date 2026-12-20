import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api";
import { oddsApiEnabled, oddsApiMeta } from "@/lib/oddsapi";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const meta = await oddsApiMeta().catch(() => null);
  return NextResponse.json({
    oddsApi: { enabled: oddsApiEnabled(), ...meta, cacheMinutes: Number(process.env.ODDS_API_CACHE_MINUTES) || 360 },
    cron: { configured: (process.env.CRON_SECRET ?? "").length >= 16 },
    serviceRole: !!process.env.SUPABASE_SERVICE_ROLE_KEY,
  });
}
