import type { NextConfig } from "next";

// Pages are static (prerendered), so per-request nonces are not possible; Next.js
// bootstraps with inline scripts, hence 'unsafe-inline' for scripts. Everything
// else is locked to this origin: no third-party scripts, fonts, frames or APIs.
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'" + (process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'"),
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
];

// Vercel preview deployments (branches other than main, private behind Vercel's
// login by default) are review builds: they show texts awaiting verification,
// with their label. Production and local builds stay in production mode unless
// NEXT_PUBLIC_CONTENT_MODE says otherwise.
const contentMode = process.env.NEXT_PUBLIC_CONTENT_MODE ?? (process.env.VERCEL_ENV === "preview" ? "preview" : "production");

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_CONTENT_MODE: contentMode },
  // The repository root has its own lockfile; this app is self-contained.
  turbopack: { root: import.meta.dirname },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
      { source: "/admin", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }, { key: "Cache-Control", value: "no-store" }] },
    ];
  },
};

export default nextConfig;
