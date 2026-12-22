import { NextResponse } from "next/server";
import { jsonError, requireUser } from "@/lib/api";
import { cashOutQuotes } from "@/lib/cashout-server";

export const dynamic = "force-dynamic";

/** Aktualne kwoty wykupu dla kuponów, na których mecz już trwa. */
export async function GET() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  try {
    return NextResponse.json({ quotes: await cashOutQuotes(auth.user.id, auth.settings) });
  } catch (err) {
    return jsonError(502, (err as Error).message);
  }
}
