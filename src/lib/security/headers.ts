/**
 * Security headers applied to every response (see next.config.ts).
 *
 * The CSP is static rather than nonce-based: Academia prerenders most pages
 * (Cache Components / Partial Prerendering), which Next.js documents as
 * incompatible with per-request nonces. Inline scripts are therefore allowed
 * ('unsafe-inline' — Next's hydration payload and the accent bootstrap), but
 * everything else is locked down: no plugins, no framing, no foreign forms,
 * and network access only to this origin and the configured Supabase project.
 */
export function contentSecurityPolicy({ supabaseUrl, dev }: { supabaseUrl: string; dev: boolean }): string {
  let supabase = "";
  let supabaseWs = "";
  try {
    if (supabaseUrl) {
      const u = new URL(supabaseUrl);
      supabase = u.origin;
      supabaseWs = `${u.protocol === "https:" ? "wss:" : "ws:"}//${u.host}`;
    }
  } catch {
    // Invalid URL: leave Supabase out of the policy.
  }
  const extra = (...v: string[]) => v.filter(Boolean).join(" ");
  const directives: Record<string, string> = {
    "default-src": "'self'",
    "script-src": extra("'self'", "'unsafe-inline'", dev ? "'unsafe-eval'" : ""),
    "style-src": "'self' 'unsafe-inline'",
    "img-src": extra("'self'", "blob:", "data:", supabase),
    "media-src": extra("'self'", "blob:", supabase),
    "font-src": "'self' data:",
    // blob:/data: are this page's own in-memory files (PDF viewer, recordings), not network access.
    "connect-src": extra("'self'", "blob:", "data:", supabase, supabaseWs, dev ? "ws:" : ""),
    "worker-src": "'self' blob:",
    "manifest-src": "'self'",
    "frame-src": "'self' blob:",
    "object-src": "'none'",
    "base-uri": "'self'",
    "form-action": "'self'",
    "frame-ancestors": "'none'",
  };
  const policy = Object.entries(directives).map(([k, v]) => `${k} ${v}`);
  if (!dev) policy.push("upgrade-insecure-requests");
  return policy.join("; ");
}

export function securityHeaders(opts: { supabaseUrl: string; dev: boolean }) {
  return [
    { key: "Content-Security-Policy", value: contentSecurityPolicy(opts) },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    // Microphone is needed by the Lecture Companion (same origin only).
    { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(), payment=(), usb=(), interest-cohort=()" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  ];
}
