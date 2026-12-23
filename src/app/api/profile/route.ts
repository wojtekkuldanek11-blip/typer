import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/api";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { data } = await supabaseAdmin().from("profiles").select("nick, avatar").eq("id", auth.user.id).maybeSingle();
  const p = data as { nick?: string; avatar?: string | null } | null;
  return NextResponse.json({ nick: p?.nick ?? "", avatar: p?.avatar ?? null, userId: auth.user.id });
}

const Body = z.object({ nick: z.string().trim().min(2, "Nick musi mieć co najmniej 2 znaki").max(24, "Nick może mieć najwyżej 24 znaki").optional(), avatar: z.string().max(24).regex(/^\P{ASCII}{1,10}\|\d{1,3}$/u, "Nieprawidłowy awatar").nullable().optional() });

export async function POST(req: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, parsed.error.issues[0]?.message ?? "Nieprawidłowy nick");
  const { error } = await supabaseAdmin().from("profiles").update(parsed.data as never).eq("id", auth.user.id);
  if (error) return jsonError(400, error.message);
  return NextResponse.json({ ok: true });
}
