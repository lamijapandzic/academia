import { NextResponse, type NextRequest } from "next/server";
import { isPublicPath, isSupabaseConfigured, LOCAL_MODE_COOKIE } from "@/lib/config";
import { refreshSession } from "@/lib/supabase/proxy";

/**
 * Optimistic routing only: refreshes the Supabase session cookie and sends
 * signed-out visitors to /login. Authorisation is enforced by Row Level
 * Security in the database and by route handlers, never here alone.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const local = request.cookies.get(LOCAL_MODE_COOKIE)?.value;
  const isPublic = isPublicPath(pathname) || pathname.startsWith("/api/");

  const toLogin = () => {
    const url = new URL("/login", request.url);
    if (pathname !== "/") url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  };

  if (!isSupabaseConfigured) {
    if (!isPublic && !local) return toLogin();
    return NextResponse.next();
  }

  const { response, userId } = await refreshSession(request);
  if (!isPublic && !userId && !local) return toLogin();
  if (userId && (pathname === "/login" || pathname === "/signup")) {
    return NextResponse.redirect(new URL("/overview", request.url));
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|icon.svg|icon-maskable.svg|manifest.webmanifest|robots.txt|sw.js|offline.html|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)"],
};
