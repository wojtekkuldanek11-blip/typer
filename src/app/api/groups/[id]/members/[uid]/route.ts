import { NextResponse } from "next/server";
import { jsonError, requireUser } from "@/lib/api";
import { isMember, memberDetail } from "@/lib/groups";

export const dynamic = "force-dynamic";

/** Kupony członka grupy – widoczne tylko dla innych członków tej samej grupy. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string; uid: string }> }) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { id, uid } = await ctx.params;
  const [me, them] = await Promise.all([isMember(id, auth.user.id), isMember(id, uid)]);
  if (!me || !them) return jsonError(404, "Ta osoba nie jest w Twojej grupie");
  try {
    return NextResponse.json(await memberDetail(id, uid));
  } catch (err) {
    return jsonError(500, (err as Error).message);
  }
}
