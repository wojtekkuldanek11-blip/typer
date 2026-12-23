import { NextResponse, type NextRequest } from "next/server";
import { requireUser, jsonError } from "@/lib/api";
import { listEvents, type View } from "@/lib/service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const view = (req.nextUrl.searchParams.get("view") ?? "upcoming") as View;
  if (!["upcoming", "live", "results", "all", "cups", "favorites"].includes(view)) return jsonError(400, "Zły widok");
  const leagues = req.nextUrl.searchParams.get("leagues")?.split(",").filter(Boolean);
  try {
    const data = await listEvents(view, auth.settings, leagues);
    if (auth.settings.onlyWithOdds && view === "upcoming") data.events = data.events.filter((e) => e.odds?.home);
    return NextResponse.json(data);
  } catch (err) {
    return jsonError(502, `Nie udało się pobrać meczów: ${(err as Error).message}`);
  }
}
