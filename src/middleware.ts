import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { SUPABASE_ANON, SUPABASE_URL } from "./lib/supabase/env";

export async function middleware(req: NextRequest) {
  const url = SUPABASE_URL;
  const anon = SUPABASE_ANON;
  if (!url.startsWith("http") || anon.length < 20) return NextResponse.next(); // ekran konfiguracji pokaże, co uzupełnić

  let res = NextResponse.next({ request: req });
  const sb = createServerClient(url, anon, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) req.cookies.set(name, value);
        res = NextResponse.next({ request: req });
        for (const { name, value, options } of list) res.cookies.set(name, value, options);
      },
    },
  });
  const { data } = await sb.auth.getUser();
  const path = req.nextUrl.pathname;
  const isPublic = path.startsWith("/login") || path.startsWith("/api/");
  if (!data.user && !isPublic) {
    const to = req.nextUrl.clone();
    to.pathname = "/login";
    to.search = "";
    // link z zaproszeniem do grupy ma przetrwać logowanie
    const kod = req.nextUrl.searchParams.get("kod");
    if (path === "/grupy" && kod && /^[A-Za-z0-9]{4,12}$/.test(kod)) to.searchParams.set("kod", kod);
    return NextResponse.redirect(to);
  }
  if (data.user && path.startsWith("/login")) {
    const to = req.nextUrl.clone();
    const kod = req.nextUrl.searchParams.get("kod");
    to.pathname = kod ? "/grupy" : "/";
    return NextResponse.redirect(to);
  }
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|offline.html|\\.well-known|.*\\.(?:png|svg|jpg|ico|json|txt)$).*)"],
};
