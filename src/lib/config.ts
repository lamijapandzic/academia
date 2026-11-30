/** Runtime configuration that is safe to expose to the browser. */
export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

/**
 * Cookie that switches the workspace to local mode: data lives only in this
 * browser's localStorage. Value "demo" seeds clearly labelled sample data.
 */
export const LOCAL_MODE_COOKIE = "academia_local";
export type LocalModeValue = "empty" | "demo";

/** Routes reachable without a session. Everything else is the private workspace. */
export const PUBLIC_PATHS = ["/", "/login", "/signup", "/forgot-password", "/reset-password", "/verify-email", "/privacy", "/auth", "/local", "/p"];

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((p) => (p === "/" ? pathname === "/" : pathname === p || pathname.startsWith(`${p}/`)));
}
