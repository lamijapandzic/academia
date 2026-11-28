import { NextResponse, type NextRequest } from "next/server";
import { LOCAL_MODE_COOKIE } from "@/lib/config";

/**
 * Switches this browser into a local workspace. `mode=demo` opens the clearly
 * labelled sample workspace; `mode=empty` opens a private, browser-only one.
 * The cookie only selects the storage backend — it grants no server access.
 */
export function GET(request: NextRequest) {
  // Never act on prefetches: they would switch workspaces without a click.
  if (request.headers.get("next-router-prefetch") || request.headers.get("purpose") === "prefetch" || request.headers.get("sec-purpose")?.includes("prefetch")) {
    return new NextResponse(null, { status: 204 });
  }
  const mode = request.nextUrl.searchParams.get("mode") === "empty" ? "empty" : "demo";
  const response = NextResponse.redirect(new URL("/overview", request.nextUrl.origin));
  response.cookies.set(LOCAL_MODE_COOKIE, mode, { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 365, httpOnly: false });
  return response;
}
