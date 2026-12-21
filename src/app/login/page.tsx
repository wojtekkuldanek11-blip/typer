"use client";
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
      {/* tło: boisko z góry i dryfujące światła stadionu */}
      <span className="pointer-events-none absolute -left-40 -top-40 h-[520px] w-[520px] animate-drift rounded-full bg-accent/[0.12] blur-3xl" aria-hidden />
      <span className="pointer-events-none absolute -bottom-48 -right-40 h-[520px] w-[520px] animate-drift rounded-full bg-[#4f8cff]/[0.08] blur-3xl [animation-delay:-9s]" aria-hidden />
      <svg className="pointer-events-none absolute left-1/2 top-1/2 h-[140vh] w-[140vh] -translate-x-1/2 -translate-y-1/2 opacity-[0.045]" viewBox="0 0 200 300" fill="none" stroke="#fff" strokeWidth="1" aria-hidden>
        <rect x="10" y="10" width="180" height="280" /><path d="M10 150h180" /><circle cx="100" cy="150" r="26" /><circle cx="100" cy="150" r="1.5" fill="#fff" />
        <rect x="55" y="10" width="90" height="42" /><rect x="78" y="10" width="44" height="16" /><rect x="55" y="248" width="90" height="42" /><rect x="78" y="274" width="44" height="16" />
      </svg>
      <form onSubmit={submit} className="card card-pad relative w-full max-w-sm animate-rise space-y-4 shadow-[0_30px_80px_-30px_rgba(0,0,0,.9)]">
        <div>
          <span className="grid h-10 w-10 animate-pop place-items-center rounded-xl bg-accent text-accent-ink shadow-glow">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
              <rect x="3" y="5" width="18" height="14" rx="2" /><path d="M12 5v14M3 12h3M18 12h3" /><circle cx="12" cy="12" r="2.4" />
            </svg>
          </span>
          <h1 className="mt-4 text-2xl font-extrabold tracking-tight">{mode === "in" ? "Zaloguj się" : "Załóż konto"}</h1>
          <p className="mt-1 text-sm text-mute">Prawdziwe mecze i kursy, wirtualne monety. Na start dostajesz 10 000.</p>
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
    </main>
  );
}
