import { NextResponse } from "next/server";
import { jsonError, requireUser } from "@/lib/api";
import { searchTeams } from "@/lib/service";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 40);
  if (q.length < 2) return NextResponse.json({ q, teams: [] });
  try {
    return NextResponse.json({ q, teams: await searchTeams(q) });
  } catch (err) {
    return jsonError(502, `Wyszukiwarka chwilowo nie działa: ${(err as Error).message}`);
  }
}
