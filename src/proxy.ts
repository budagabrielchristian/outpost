import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isSupabaseConfigured } from "@/lib/supabase/config";

const PROTECTED = ["/students", "/account", "/lessons"];

/** Keeps the Supabase session fresh and sends guests away from signed-in pages. */
export async function proxy(request: NextRequest) {
  if (!isSupabaseConfigured) return NextResponse.next();

  let response = NextResponse.next({ request });

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // Checks the token's signature here (and refreshes it when it has expired). getUser() would ask
  // the auth server on every page and every prefetch. The database still checks each query itself.
  const { data: auth } = await supabase.auth.getClaims();
  const user = auth?.claims.sub ?? null;

  const path = request.nextUrl.pathname;
  if (!user && PROTECTED.some((p) => path === p || path.startsWith(p + "/"))) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }

  // Guests get the landing page at "/". The address stays the same.
  if (!user && path === "/") {
    const url = request.nextUrl.clone();
    url.pathname = "/landing";
    const landing = NextResponse.rewrite(url, { request });
    response.cookies.getAll().forEach((c) => landing.cookies.set(c));
    return landing;
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|data/|engine/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|mp3|wav)$).*)"],
};
