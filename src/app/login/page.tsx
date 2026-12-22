"use client";
import { Logo } from "@/components/logo";
import { TAGLINE } from "@/lib/brand";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setBusy(true);
    setMsg(null);
    const sb = supabaseBrowser();
    const res = mode === "in"
      ? await sb.auth.signInWithPassword({ email, password })
      : await sb.auth.signUp({ email, password });
    setBusy(false);
    if (res.error) return setMsg({ text: res.error.message });
    if (mode === "up" && !res.data.session) {
      return setMsg({ ok: true, text: "Konto utworzone. Potwierdź adres e-mail (link w skrzynce) albo wyłącz potwierdzanie w Supabase: Authentication → Providers → Email." });
    }
    const kod = new URLSearchParams(window.location.search).get("kod");
    router.replace(kod && /^[A-Za-z0-9]{4,12}$/.test(kod) ? `/grupy?kod=${kod}` : "/");
    router.refresh();
  };

  return (
    <main className="relative grid min-h-screen place-items-center overflow-hidden px-4">
      <div className="pointer-events-none absolute inset-0 bg-[url(/brand/stadion.jpg)] bg-cover bg-top" aria-hidden />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-ground/80" aria-hidden />
      <div className="relative w-full max-w-sm py-8">
      <div className="mb-6 flex animate-rise justify-center"><Logo size={190} stacked /></div>
      <form onSubmit={submit} className="card card-pad relative w-full animate-rise !bg-panel/85 !backdrop-blur-xl space-y-4 shadow-[0_30px_80px_-30px_rgba(0,0,0,.9)]">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight">{mode === "in" ? "Zaloguj się" : "Załóż konto"}</h1>
          <p className="mt-1 text-sm text-mute">{TAGLINE} Na start dostajesz 10 000.</p>
        </div>
        <div>
          <label className="label" htmlFor="email">E-mail</label>
          <input id="email" type="email" autoComplete="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="password">Hasło</label>
          <input id="password" type="password" autoComplete={mode === "in" ? "current-password" : "new-password"} minLength={6} required className="input" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {msg ? <p className={`text-sm ${msg.ok ? "text-win" : "text-loss"}`}>{msg.text}</p> : null}
        <button className="btn-primary w-full" disabled={busy}>{busy ? "Chwila…" : mode === "in" ? "Zaloguj" : "Załóż konto"}</button>
        <button type="button" className="w-full text-center text-xs text-mute hover:text-ink" onClick={() => setMode(mode === "in" ? "up" : "in")}>
          {mode === "in" ? "Pierwszy raz? Załóż konto" : "Masz konto? Zaloguj się"}
        </button>
      </form>
      </div>
    </main>
  );
}
