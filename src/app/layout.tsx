import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { supabaseConfigured } from "@/lib/supabase/env";
import { BRAND, TAGLINE } from "@/lib/brand";
import { Splash, SPLASH_SCRIPT } from "@/components/splash";
import { SwRegister } from "@/components/sw-register";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000"),
  // podgląd linku wysłanego np. na WhatsAppie
  openGraph: { title: BRAND, description: TAGLINE, images: [{ url: "/brand/baner.jpg", width: 1200, height: 675 }], locale: "pl_PL", type: "website" },
  title: { default: BRAND, template: `%s | ${BRAND}` },
  description: "Prywatna aplikacja do wirtualnego typowania meczów na prawdziwych danych.",
  appleWebApp: { capable: true, title: BRAND, statusBarStyle: "black-translucent" },
  icons: { icon: "/icons/icon-192.png", apple: "/apple-touch-icon.png" },
};
export const viewport: Viewport = { themeColor: "#0a0d10", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pl" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SPLASH_SCRIPT }} />
        {["shield.png", "arrow.png", "word.png", "stadion.jpg"].map((f) => <link key={f} rel="preload" as="image" href={`/brand/${f}`} />)}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Saira:ital,wght@1,700;1,800&family=Saira+Semi+Condensed:wght@500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body className="font-sans"><Splash />{supabaseConfigured() ? children : <SetupNotice />}<SwRegister /></body>
    </html>
  );
}

function SetupNotice() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-16">
      <h1 className="text-3xl font-bold">Prawie gotowe – brakuje konfiguracji</h1>
      <p className="mt-3 text-mute">Aplikacja nie widzi danych do bazy Supabase. Zrób to raz:</p>
      <ol className="mt-6 list-decimal space-y-3 pl-5 text-sm leading-relaxed">
        <li>Skopiuj plik <code className="rounded bg-panel2 px-1.5 py-0.5">.env.example</code> jako <code className="rounded bg-panel2 px-1.5 py-0.5">.env.local</code>.</li>
        <li>W Supabase otwórz <b>Project Settings → API</b> i wklej <b>Project URL</b>, <b>anon key</b> i <b>service_role key</b>.</li>
        <li>W Supabase otwórz <b>SQL Editor</b>, wklej zawartość <code className="rounded bg-panel2 px-1.5 py-0.5">supabase/schema.sql</code> i kliknij <b>Run</b>. Potem to samo z plikami <code className="rounded bg-panel2 px-1.5 py-0.5">nowosci.sql</code> i <code className="rounded bg-panel2 px-1.5 py-0.5">liga.sql</code>.</li>
        <li>Zatrzymaj i uruchom ponownie <code className="rounded bg-panel2 px-1.5 py-0.5">npm run dev</code>.</li>
      </ol>
      <p className="mt-6 text-sm text-mute">Szczegóły krok po kroku są w pliku README.md.</p>
    </main>
  );
}
