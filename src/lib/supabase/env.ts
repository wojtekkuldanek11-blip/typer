/**
 * Adres projektu Supabase zawsze w postaci https://<ref>.supabase.co
 * (ucina np. /rest/v1/, ukośnik na końcu, spacje; rozpoznaje też wklejony adres panelu).
 */
export function normalizeSupabaseUrl(raw: string | undefined): string {
  const v = (raw ?? "").trim().replace(/^["']|["']$/g, "");
  if (!v) return "";
  const dash = v.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/i);
  if (dash) return `https://${dash[1]}.supabase.co`;
  try {
    return new URL(v.startsWith("http") ? v : `https://${v}`).origin;
  } catch {
    return v;
  }
}

export const SUPABASE_URL = normalizeSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
export const SUPABASE_ANON = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim().replace(/^["']|["']$/g, "");

export function supabaseConfigured(): boolean {
  return SUPABASE_URL.startsWith("http") && SUPABASE_ANON.length > 20;
}
