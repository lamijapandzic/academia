import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured, LOCAL_MODE_COOKIE } from "@/lib/config";
import { safeNext } from "@/lib/auth-schemas";

/** OAuth and email-link (PKCE) callback: exchanges the one-time code for a session cookie. */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get("code");
  const next = safeNext(url.searchParams.get("next"));
  if (!isSupabaseConfigured || !code) return NextResponse.redirect(new URL("/login?error=link", url.origin));

  const supabase = await getSupabaseServerClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(new URL("/login?error=link", url.origin));
  // Best effort: OAuth, email confirmation and recovery links all land here.
  await supabase.rpc("log_audit_event", { p_action: "account.signed_in", p_details: { method: "link" } }).then(
    () => undefined,
    () => undefined,
  );

  const response = NextResponse.redirect(new URL(next, url.origin));
  response.cookies.delete(LOCAL_MODE_COOKIE);
  return response;
}
