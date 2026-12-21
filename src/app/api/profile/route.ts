import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/api";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { data } = await supabaseAdmin().from("profiles").select("nick").eq("id", auth.user.id).maybeSingle();
  return NextResponse.json({ nick: (data as { nick?: string } | null)?.nick ?? "" });
}

const Body = z.object({ nick: z.string().trim().min(2, "Nick musi mieć co najmniej 2 znaki").max(24, "Nick może mieć najwyżej 24 znaki") });

export async function POST(req: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, parsed.error.issues[0]?.message ?? "Nieprawidłowy nick");
  const { error } = await supabaseAdmin().from("profiles").update({ nick: parsed.data.nick } as never).eq("id", auth.user.id);
  if (error) return jsonError(400, error.message);
  return NextResponse.json({ nick: parsed.data.nick });
}
