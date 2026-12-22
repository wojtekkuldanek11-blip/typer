import { jsonError, requireUser } from "@/lib/api";
import { shareGroup } from "@/lib/groups";
import { betImage } from "@/lib/share-image";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { BetRow } from "@/lib/db-types";

export const dynamic = "force-dynamic";

/** Kupon jako obrazek PNG: własny albo osoby z tej samej grupy. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return jsonError(400, "Zły identyfikator");
  const { data } = await supabaseAdmin().from("bets").select("*, bet_selections(*), profiles(nick)").eq("id", id).maybeSingle();
  const bet = data as unknown as (BetRow & { user_id: string; profiles: { nick: string | null } | null }) | null;
  if (!bet || (bet.user_id !== auth.user.id && !(await shareGroup(auth.user.id, bet.user_id)))) return jsonError(404, "Nie ma takiego kuponu");
  try {
    return await betImage(bet, bet.profiles?.nick || "Gracz");
  } catch (err) {
    return jsonError(500, `Nie udało się zrobić obrazka: ${(err as Error).message}`);
  }
}
