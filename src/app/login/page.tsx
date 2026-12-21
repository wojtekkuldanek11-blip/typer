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
    <main className="grid min-h-screen place-items-center px-4">
      <form onSubmit={submit} className="card card-pad w-full max-w-sm animate-fadeIn space-y-4">
        <div>
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent text-accent-ink">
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
