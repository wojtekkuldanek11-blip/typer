import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/api";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { myGroups } from "@/lib/groups";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  try {
    return NextResponse.json({ groups: await myGroups(auth.user.id) });
  } catch (err) {
    return jsonError(500, (err as Error).message);
  }
}

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), name: z.string().trim().min(2, "Nazwa musi mieć co najmniej 2 znaki").max(40, "Nazwa może mieć najwyżej 40 znaków") }),
  z.object({ action: z.literal("join"), code: z.string().trim().min(4).max(12) }),
]);

export async function POST(req: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, parsed.error.issues[0]?.message ?? "Nieprawidłowe dane");
  const b = parsed.data;
  const { data, error } = b.action === "create"
    ? await supabaseAdmin().rpc("create_group" as never, { p_user: auth.user.id, p_name: b.name } as never)
    : await supabaseAdmin().rpc("join_group" as never, { p_user: auth.user.id, p_code: b.code } as never);
  if (error) return jsonError(400, error.message);
  return NextResponse.json({ id: data });
}
